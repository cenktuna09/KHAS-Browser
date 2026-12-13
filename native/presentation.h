#pragma once
#include <memory>
#include <string>
#include "cadence.h"
namespace content {
class WebContents;
}
namespace khas {
class Presentation {
 public:
  virtual ~Presentation() = default;
  virtual std::string Status(content::WebContents* tab) const = 0;
};
bool Eligible(content::WebContents* tab);
std::unique_ptr<Presentation> Start(content::WebContents* tab, Mode mode);
}  // namespace khas
