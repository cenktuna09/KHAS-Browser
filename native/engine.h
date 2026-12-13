#pragma once
#include <cstdint>
#include <memory>
#include <span>
#include <string>
#include <vector>

namespace khas {
struct Frame {
  std::vector<uint8_t> rgba;
  double pair_ms = -1;
  double mid_ms = -1;
};

// Owned and called on one sequenced worker. Empty output means present
// original.
class Engine {
 public:
  Engine();
  ~Engine();
  Engine(const Engine&) = delete;
  Engine& operator=(const Engine&) = delete;
  bool Open(const std::wstring& dll,
            const std::string& models,
            uint32_t width,
            uint32_t height);
  Frame Generate(std::span<const uint8_t> a,
                 std::span<const uint8_t> b,
                 float phase);
  std::string Device() const;

 private:
  struct Impl;
  std::unique_ptr<Impl> impl_;
};
}  // namespace khas
