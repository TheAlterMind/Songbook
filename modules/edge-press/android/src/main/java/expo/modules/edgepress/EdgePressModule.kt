package expo.modules.edgepress

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EdgePressModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("EdgePress")
    View(EdgePressView::class) {}
  }
}
