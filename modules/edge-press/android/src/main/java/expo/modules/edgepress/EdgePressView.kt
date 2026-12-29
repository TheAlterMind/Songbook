package expo.modules.edgepress

import android.content.Context
import android.graphics.Rect
import android.os.Build
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/** Draws nothing. Where it lies, Android does not start its back swipe from the edge of the screen. */
class EdgePressView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    super.onLayout(changed, l, t, r, b)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      systemGestureExclusionRects = listOf(Rect(0, 0, r - l, b - t))
    }
  }
}
