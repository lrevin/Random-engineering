package expo.modules.homewidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** 홈 화면 위젯에 보여 줄 값 저장 · 위젯 추가 요청 (src/lib/home-widget.ts) */
class HomeWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("no context")

  override fun definition() = ModuleDefinition {
    Name("HomeWidget")

    /** 연속 일수(aliveUntil 날까지 유효) · 오늘의 주제(day 날에만 보임) 저장 후 위젯 다시 그리기 */
    Function("set") { streak: Int, aliveUntil: String, day: String, topic: String, done: Boolean ->
      val ctx = context
      ctx.getSharedPreferences(HomeWidgetProvider.PREFS, Context.MODE_PRIVATE).edit()
        .putInt("streak", streak).putString("aliveUntil", aliveUntil).putString("day", day).putString("topic", topic).putBoolean("done", done)
        .apply()
      HomeWidgetProvider.refresh(ctx)
    }

    /** 홈 화면에 놓인 위젯 수 */
    Function("count") { HomeWidgetProvider.ids(context).size }

    /** 런처에 위젯 추가 창을 띄움. 지원하지 않는 런처면 false */
    Function("pin") {
      val ctx = context
      val manager = AppWidgetManager.getInstance(ctx)
      if (Build.VERSION.SDK_INT < 26 || !manager.isRequestPinAppWidgetSupported) return@Function false
      manager.requestPinAppWidget(ComponentName(ctx, HomeWidgetProvider::class.java), null, null)
    }
  }
}
