#include <cassert>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <limits>
#include "cadence.h"
#include "engine.h"
using namespace std;
vector<uint8_t> read_frame(const char* path) {
  ifstream in(path, ios::binary);
  return {istreambuf_iterator<char>(in), istreambuf_iterator<char>()};
}
int main() {
  using namespace khas;
  assert(ParseMode("Bu sekmede 30 FPS anime modunu aç") == Mode::kAnime30);
  assert(!ParseMode("Bu sekmede 30 FPS anime modunu aç ve tüm sekmeleri oku"));
  assert(!ParseMode("javascript:alert(1)"));
  Cadence cadence;
  int total = 0, mids = 0;
  for (int i = 0; i < 56; ++i) {
    for (float phase : cadence.Phases(Mode::kAnime30, i * 1000. / 14,
                                      (i + 1) * 1000. / 14, 1, .1)) {
      assert(phase >= 0 && phase < 1);
      assert(abs((i + phase) * 1000. / 14 - total * 1000. / 30) < .001);
      ++total;
      if (phase > 0)
        ++mids;
    }
  }
  assert(total == 120 && mids == 112);
  assert(cadence.Phases(Mode::kAdaptive, 0, 70, 30, .1).empty());
  assert(cadence.Phases(Mode::kAdaptive, 0, 70, 1, 0).empty());
  assert(cadence.Phases(Mode::kAdaptive, 0, 70, 1, .1).size() == 1);
  assert(cadence.Phases(Mode::kOff, 0, 70, 1, .1).empty());
  assert(cadence.Phases(Mode::kDouble, 0, 70, 1, .1).at(0) == .5f);
  cout << "cadence and command tests passed" << endl;
#ifndef KHAS_PORTABLE
  khas::Engine e;
  auto dll =
      filesystem::absolute("flyhigh-v0.21.0-windows-x86_64/lib/flyhigh.dll")
          .wstring();
  string models = "flyhigh/models";
  assert(!e.Open(dll + L".missing", models, 640, 360));
  assert(!e.Open(dll, models + "-missing", 640, 360));
  assert(!e.Open(dll, models, 0, 360));
  assert(e.Generate({}, {}, .5f).rgba.empty());
  assert(e.Open(dll, models, 640, 360));
  cout << e.Device() << endl;
  auto a = read_frame("out/a.rgba"), b = read_frame("out/b.rgba");
  assert(a.size() == 640 * 360 * 4 && a.size() == b.size());
  assert(e.Generate(a, {}, .5f).rgba.empty());
  for (float t : {-1.f, 0.f, 1.f, numeric_limits<float>::quiet_NaN()})
    assert(e.Generate(a, b, t).rgba.empty());
  auto frame = e.Generate(a, b, .5f);
  assert(frame.rgba.size() == a.size() && frame.rgba != a && frame.rgba != b);
  ofstream("out/mid.rgba", ios::binary)
      .write(reinterpret_cast<const char*>(frame.rgba.data()),
             frame.rgba.size());
  cout << "pair_ms=" << frame.pair_ms << " mid_ms=" << frame.mid_ms << endl;
#endif
}
