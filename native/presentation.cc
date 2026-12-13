#include "presentation.h"

#include <algorithm>
#include <cmath>
#include <utility>
#include <vector>

#include "base/files/file_path.h"
#include "base/functional/bind.h"
#include "base/memory/weak_ptr.h"
#include "base/path_service.h"
#include "base/strings/stringprintf.h"
#include "base/task/bind_post_task.h"
#include "base/task/sequenced_task_runner.h"
#include "base/task/thread_pool.h"
#include "base/threading/sequence_bound.h"
#include "base/timer/timer.h"
#include "components/tabs/public/tab_interface.h"
#include "components/viz/common/frame_timing_details.h"
#include "ui/compositor/compositor.h"
#include "components/viz/common/frame_sinks/copy_output_result.h"
#include "content/public/browser/render_widget_host_view.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_contents_observer.h"
#include "engine.h"
#include "third_party/skia/include/core/SkBitmap.h"
#include "third_party/skia/include/core/SkPixmap.h"
#include "ui/aura/window.h"
#include "ui/compositor/layer_delegate.h"
#include "ui/compositor/layer_textured.h"
#include "ui/compositor/paint_recorder.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/image/image_skia.h"

namespace khas {
bool Eligible(content::WebContents* tab) {
  if (!tab || tab->GetVisibility() != content::Visibility::VISIBLE ||
      !tab->GetRenderWidgetHostView())
    return false;
  auto* entry = tabs::TabInterface::MaybeGetFromContents(tab);
  if (!entry || !entry->IsActivated())
    return false;
  const auto& url = tab->GetLastCommittedURL();
  return (url.SchemeIs("https") && url.host() == "www.youtube.com") ||
         (url.SchemeIs("http") && url.host() == "127.0.0.1" &&
          url.port() == "8765");
}

namespace {
using Clock = base::TimeTicks;
using Bytes = std::vector<uint8_t>;
struct Output {
  SkBitmap image;
  double phase;
  double gpu_ms;
};
struct Batch {
  std::vector<Output> frames;
  bool failed = false;
  bool changed = false;
  double dt = 0;
};
class Worker {
 public:
  explicit Worker(Mode mode) : mode_(mode) {}
  Batch Push(SkBitmap bitmap, Clock now) {
    Batch batch;
    const int w = bitmap.width(), h = bitmap.height();
    if (w < 64 || h < 64 || w > 4096 || h > 4096)
      return Failure();
    Bytes pixels(size_t(w) * h * 4);
    auto info =
        SkImageInfo::Make(w, h, kRGBA_8888_SkColorType, kOpaque_SkAlphaType);
    if (!bitmap.readPixels(info, pixels.data(), w * 4, 0, 0))
      return Failure();
    if (size_ != gfx::Size(w, h)) {
      base::FilePath path;
      if (!base::PathService::Get(base::DIR_EXE, &path))
        return Failure();
      path = path.AppendASCII("khas");
      if (!engine_.Open(path.AppendASCII("flyhigh.dll").value(),
                        path.AppendASCII("models").AsUTF8Unsafe(), w, h))
        return Failure();
      size_ = gfx::Size(w, h);
      last_.clear();
    }
    if (last_ == pixels)
      return batch;
    batch.changed = true;
    if (zero_.is_null())
      zero_ = now;
    const double t = (now - zero_).InMillisecondsF();
    const double dt = t - last_time_;
    if (!last_.empty() && dt >= 2 && dt <= 200) {
      batch.dt = dt;
      double diff = 0;
      for (size_t i = 0; i < pixels.size(); i += 32)
        diff += std::abs(int(pixels[i]) - int(last_[i]));
      const double motion = diff * 32 / (255 * pixels.size());
      if (mode_ != Mode::kAnime30)
        batch.frames.push_back({last_bitmap_, 0, -1});
      auto phases = cadence_.Phases(mode_, last_time_, t, gpu_ms_, motion);
      for (float phase : phases) {
        if (phase == 0) {
          batch.frames.push_back({last_bitmap_, 0, -1});
          continue;
        }
        auto result = engine_.Generate(last_, pixels, phase);
        if (result.rgba.empty())
          return Failure();
        SkBitmap mid;
        if (!mid.tryAllocN32Pixels(w, h, true) ||
            !mid.writePixels(SkPixmap(info, result.rgba.data(), w * 4)))
          return Failure();
        mid.setImmutable();
        if (result.pair_ms >= 0 && result.mid_ms >= 0)
          gpu_ms_ = result.pair_ms + result.mid_ms;
        batch.frames.push_back({mid, phase, gpu_ms_});
      }
    } else {
      cadence_.Reset();
    }
    last_time_ = t;
    last_bitmap_ = bitmap;
    last_ = std::move(pixels);
    return batch;
  }

 private:
  Batch Failure() {
    Batch batch;
    batch.failed = true;
    return batch;
  }
  Mode mode_;
  Engine engine_;
  Cadence cadence_;
  gfx::Size size_;
  Clock zero_;
  double last_time_ = 0, gpu_ms_ = -1;
  Bytes last_;
  SkBitmap last_bitmap_;
};

class Overlay final : public Presentation,
                      public content::WebContentsObserver,
                      public ui::LayerDelegate {
 public:
  Overlay(content::WebContents* tab, Mode mode)
      : WebContentsObserver(tab),
        worker_(base::ThreadPool::CreateSequencedTaskRunner(
                    {base::MayBlock(), base::TaskPriority::USER_VISIBLE}),
                mode) {
    capture_.Start(FROM_HERE, base::Milliseconds(8), this, &Overlay::Capture);
  }
  ~Overlay() override { Stop(); }
  std::string Status(content::WebContents* tab) const override {
    if (web_contents() != tab || !capture_.IsRunning())
      return "Kapalı";
    if (started_.is_null())
      return "Kaynak kare bekleniyor";
    double seconds = (Clock::Now() - started_).InSecondsF();
    if (seconds < 1 || !sources_)
      return "Ölçüm başlıyor";
    auto report = base::StringPrintf(
        "Kaynak %.1f FPS, üretim %.1f FPS, ara kare %.1f FPS, çizim isteği %.1f FPS, sunum %.1f FPS. ",
        sources_ / seconds, generated_ / seconds, mids_ / seconds, draws_ / seconds,
        shown_ / seconds);
    if (!intervals_.empty()) {
      report += base::StringPrintf(
          "Aralık p50/p95 %.1f/%.1f ms, kare yaşı %.1f/%.1f ms. ",
          Percentile(intervals_, .5), Percentile(intervals_, .95),
          Percentile(ages_, .5), Percentile(ages_, .95));
    }
    if (gpu_samples_)
      report += base::StringPrintf("GPU ortalaması %.2f ms. ",
                                   gpu_sum_ / gpu_samples_);
    if (!layer_)
      return report + "Orijinal görüntü gösteriliyor.";
    return report + (mids_ ? "Ara kareler hareketi yumuşatırken bir kaynak "
                             "kare kadar gecikme ekleyebilir."
                           : "Henüz ara kare sunulmadı.");
  }

 private:
  static double Percentile(std::vector<double> values, double p) {
    std::sort(values.begin(), values.end());
    return values[static_cast<size_t>(std::ceil(p * values.size())) - 1];
  }
  void Presented(Clock source, const viz::FrameTimingDetails& details) {
    const auto stamp = details.presentation_feedback.timestamp;
    if (stamp <= last_shown_ || stamp < source)
      return;
    if (!last_shown_.is_null()) {
      if (intervals_.size() >= 4096) {
        intervals_.clear();
        ages_.clear();
      }
      intervals_.push_back((stamp - last_shown_).InMillisecondsF());
      ages_.push_back((stamp - source).InMillisecondsF());
    }
    last_shown_ = stamp;
    ++shown_;
  }
  void Stop() {
    capture_.Stop();
    weak_.InvalidateWeakPtrs();
    layer_.reset();
    image_ = gfx::ImageSkia();
    worker_.Reset();
    Observe(nullptr);
  }
  void WebContentsDestroyed() override { Stop(); }
  void PrimaryPageChanged(content::Page&) override { Stop(); }
  void OnVisibilityChanged(content::Visibility visibility) override {
    if (visibility != content::Visibility::VISIBLE)
      Stop();
  }
  void Capture() {
    if (!Eligible(web_contents())) {
      Stop();
      return;
    }
    if (!changed_.is_null() &&
        Clock::Now() - changed_ > base::Milliseconds(220))
      layer_.reset();
    if (busy_)
      return;
    busy_ = true;
    auto* view = web_contents()->GetRenderWidgetHostView();
    const gfx::Size size = view->GetViewBounds().size();
    if (size.IsEmpty() || size != bounds_) {
      bounds_ = size;
      resize_ = Clock::Now();
      layer_.reset();
      busy_ = false;
      return;
    }
    if (Clock::Now() - resize_ < base::Milliseconds(125)) {
      busy_ = false;
      return;
    }
    view->CopyFromSurface(
        gfx::Rect(), size, base::Milliseconds(150),
        base::BindPostTaskToCurrentDefault(base::BindOnce(
            &Overlay::Copied, weak_.GetWeakPtr(), Clock::Now())));
  }
  void Copied(Clock time, const content::CopyFromSurfaceResult& result) {
    if (!Eligible(web_contents())) {
      Stop();
      return;
    }
    if (!result.has_value()) {
      busy_ = false;
      layer_.reset();
      if (++missed_ >= 6)
        Stop();
      return;
    }
    missed_ = 0;
    worker_.AsyncCall(&Worker::Push)
        .WithArgs(result.value().bitmap, time)
        .Then(base::BindOnce(&Overlay::Ready, weak_.GetWeakPtr(), time));
  }
  void Ready(Clock time, Batch batch) {
    busy_ = false;
    if (batch.failed || !Eligible(web_contents())) {
      Stop();
      return;
    }
    if (!batch.changed)
      return;
    if (started_.is_null()) {
      started_ = Clock::Now();
      return;
    }
    ++sources_;
    for (const auto& output : batch.frames) {
      if (output.phase > 0)
        ++generated_;
    }
    changed_ = time;
    if (batch.frames.empty() ||
        (Clock::Now() - time).InMillisecondsF() > batch.dt) {
      layer_.reset();
      return;
    }
    for (auto& output : batch.frames) {
      auto due = time + base::Milliseconds(12 + batch.dt * output.phase);
      base::SequencedTaskRunner::GetCurrentDefault()->PostDelayedTask(
          FROM_HERE,
          base::BindOnce(&Overlay::Present, weak_.GetWeakPtr(), time, batch.dt,
                         std::move(output)),
          std::max(base::TimeDelta(), due - Clock::Now()));
    }
  }
  void Present(Clock time, double dt, Output output) {
    if (time < latest_draw_ || !Eligible(web_contents()))
      return;
    latest_draw_ = time;
    auto* window = web_contents()->GetRenderWidgetHostView()->GetNativeView();
    if (!window || !window->layer() ||
        window->bounds().size() !=
            gfx::Size(output.image.width(), output.image.height())) {
      layer_.reset();
      return;
    }
    if (!layer_ || layer_->parent() != window->layer()) {
      layer_ = std::make_unique<ui::LayerTextured>();
      layer_->set_delegate(this);
      window->layer()->Add(layer_.get());
    }
    image_ = gfx::ImageSkia::CreateFrom1xBitmap(output.image);
    layer_->SetBounds(gfx::Rect(window->bounds().size()));
    layer_->SchedulePaint(gfx::Rect(layer_->size()));
    if (auto* compositor = layer_->GetCompositor()) {
      compositor->RequestSuccessfulPresentationTimeForNextFrame(
          base::BindOnce(&Overlay::Presented, weak_.GetWeakPtr(),
                         time - base::Milliseconds(dt * (1 - output.phase))));
    }
    ++draws_;
    if (output.phase > 0) {
      ++mids_;
      if (output.gpu_ms >= 0) {
        ++gpu_samples_;
        gpu_sum_ += output.gpu_ms;
      }
    }
  }
  void OnPaintLayer(const ui::PaintContext& context) override {
    ui::PaintRecorder recorder(context, layer_->size());
    recorder.canvas()->DrawImageInt(image_, 0, 0);
  }
  void OnDeviceScaleFactorChanged(float, float) override {}
  base::SequenceBound<Worker> worker_;
  base::RepeatingTimer capture_;
  Clock started_, changed_, last_shown_, resize_, latest_draw_;
  gfx::Size bounds_;
  int missed_ = 0;
  std::vector<double> intervals_, ages_;
  int generated_ = 0, shown_ = 0;
  bool busy_ = false;
  int sources_ = 0, mids_ = 0, draws_ = 0, gpu_samples_ = 0;
  double gpu_sum_ = 0;
  gfx::ImageSkia image_;
  std::unique_ptr<ui::LayerTextured> layer_;
  base::WeakPtrFactory<Overlay> weak_{this};
};
}  // namespace
std::unique_ptr<Presentation> Start(content::WebContents* tab, Mode mode) {
  if (!Eligible(tab) || mode == Mode::kOff)
    return nullptr;
  return std::make_unique<Overlay>(tab, mode);
}
}  // namespace khas
