#include "engine.h"
#include <windows.h>
#include "flyhigh.h"
#if __has_include("base/memory/raw_ptr.h")
#include "base/memory/raw_ptr.h"
#else
template <typename T>
using raw_ptr = T*;
#endif

namespace khas {
#define KHAS_ABI(X)                                                           \
  X(engine_create)                                                            \
  X(engine_destroy) X(engine_info) X(model_load) X(model_destroy)             \
      X(session_options_init) X(session_create) X(session_destroy)            \
          X(session_add_input) X(session_add_output) X(session_write_rgba)    \
              X(session_pair_timed) X(session_mid_timed) X(session_read_rgba) \
                  X(session_warm_up)

struct Engine::Impl {
  HMODULE dll = nullptr;
  raw_ptr<FhEngine> engine = nullptr;
  raw_ptr<FhModel> model = nullptr;
  raw_ptr<FhSession> session = nullptr;
  int a = -1, b = -1, out = -1;
  size_t bytes = 0;
#define DECLARE(name) decltype(&fh_##name) name = nullptr;
  KHAS_ABI(DECLARE)
#undef DECLARE
  ~Impl() {
    if (session)
      session_destroy(session);
    if (model)
      model_destroy(model);
    if (engine)
      engine_destroy(engine);
    if (dll)
      FreeLibrary(dll);
  }
};

Engine::Engine() = default;
Engine::~Engine() = default;

bool Engine::Open(const std::wstring& dll,
                  const std::string& models,
                  uint32_t w,
                  uint32_t h) {
  impl_.reset();
  if (w < 64 || h < 64 || w > 4096 || h > 4096)
    return false;
  auto p = std::make_unique<Impl>();
  p->dll = LoadLibraryExW(
      dll.c_str(), nullptr,
      LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
  if (!p->dll)
    return false;
#define BIND(name)                               \
  p->name = reinterpret_cast<decltype(p->name)>( \
      GetProcAddress(p->dll, "fh_" #name));      \
  if (!p->name)                                  \
    return false;
  KHAS_ABI(BIND)
#undef BIND
#undef KHAS_ABI
  p->model = p->model_load(models.c_str());
  if (!p->model)
    return false;
  // The Vulkan runtime may retain thread-local destructors after shutdown.
  // Keep the validated FlyHigh module mapped until process exit.
  HMODULE pinned = nullptr;
  if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_PIN, dll.c_str(),
                          &pinned) ||
      pinned != p->dll)
    return false;
  p->engine = p->engine_create(nullptr);
  if (!p->engine)
    return false;
  FhSessionOptions opts{};
  if (p->session_options_init(&opts, sizeof opts, w, h) < 0)
    return false;
  opts.fast_render = opts.linear_t = 0;
  p->session = p->session_create(p->engine, p->model, &opts);
  if (!p->session)
    return false;
  p->a = p->session_add_input(p->session);
  p->b = p->session_add_input(p->session);
  p->out = p->session_add_output(p->session);
  if (p->a < 0 || p->b < 0 || p->out < 0 || p->session_warm_up(p->session) < 0)
    return false;
  p->bytes = size_t(w) * h * 4;
  impl_ = std::move(p);
  return true;
}

std::string Engine::Device() const {
  char buf[2048]{};
  if (!impl_ || impl_->engine_info(impl_->engine, buf, sizeof buf) < 0)
    return {};
  return buf;
}

Frame Engine::Generate(std::span<const uint8_t> a,
                       std::span<const uint8_t> b,
                       float phase) {
  if (!impl_ || !(phase > 0 && phase < 1))
    return {};
  const auto& p = *impl_;
  if (a.size() != p.bytes || b.size() != p.bytes)
    return {};
  Frame f;
  if (p.session_write_rgba(p.session, p.a, a.data(), a.size()) < 0 ||
      p.session_write_rgba(p.session, p.b, b.data(), b.size()) < 0)
    return {};
  int pair = p.session_pair_timed(p.session, p.a, p.b, &f.pair_ms);
  if (pair < 0)
    return {};
  if (!pair)
    f.pair_ms = -1;
  int mid = p.session_mid_timed(p.session, phase, p.out, &f.mid_ms);
  if (mid < 0)
    return {};
  if (!mid)
    f.mid_ms = -1;
  f.rgba.resize(p.bytes);
  if (p.session_read_rgba(p.session, p.out, f.rgba.data(), p.bytes) < 0)
    return {};
  return f;
}
}  // namespace khas
