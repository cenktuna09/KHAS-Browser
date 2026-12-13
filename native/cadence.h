#pragma once
#include <cmath>
#include <optional>
#include <string_view>
#include <vector>

namespace khas {
enum class Mode { kOff, kDouble, kAnime30, kAdaptive };
inline std::optional<Mode> ParseMode(std::string_view command) {
  if (command == "off")
    return Mode::kOff;
  if (command == "double")
    return Mode::kDouble;
  if (command == "adaptive")
    return Mode::kAdaptive;
  if (command == "anime30" || command == "Bu sekmede 30 FPS anime modunu aç")
    return Mode::kAnime30;
  return std::nullopt;
}

// Time is in milliseconds. Process only a completed pair, never extrapolate.
// Output deadlines are shifted by one source period for interpolation.
class Cadence {
 public:
  void Reset() {
    next_ = -1;
    skip_ = 0;
  }
  std::vector<float> Phases(Mode mode,
                            double start,
                            double end,
                            double gpu_ms,
                            double motion) {
    const double dt = end - start;
    if (!(start >= 0 && dt >= 2 && dt <= 250) || mode == Mode::kOff) {
      Reset();
      return {};
    }
    if (mode == Mode::kDouble)
      return {.5f};
    if (mode == Mode::kAdaptive) {
      if (!(motion > 0.0001 && motion < .32))
        return {};
      if (gpu_ms > dt * .35 && ++skip_ < 7)
        return {};
      skip_ = 0;
      return {.5f};
    }
    if (dt <= 1000.0 / 30.0) {
      Reset();
      return {};
    }
    constexpr double tick = 1000.0 / 30.0;
    if (next_ < start - .001 || next_ > end + tick)
      next_ = start;
    std::vector<float> result;
    for (; next_ < end - .001; next_ += tick)
      result.push_back(static_cast<float>(
          (next_ - start < .001) ? 0 : (next_ - start) / dt));
    return result;
  }

 private:
  double next_ = -1;
  int skip_ = 0;
};
}  // namespace khas
