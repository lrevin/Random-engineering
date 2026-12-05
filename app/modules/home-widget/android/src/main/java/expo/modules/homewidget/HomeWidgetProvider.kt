package expo.modules.homewidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * 홈 화면 위젯: 연속 공부 일수 + 오늘의 주제. 값은 앱이 HomeWidgetModule.set 으로 저장해 둠.
 * 앱을 열지 않은 채 날이 바뀌면: 이어질 수 있는 날(aliveUntil)이 지난 연속 일수는 0, 지난 날의 주제는 숨김
 */
class HomeWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    draw(context, manager, ids)
  }

  companion object {
    const val PREFS = "ppobgong_home_widget"

    /** 한국 날짜 'yyyy-MM-dd' */
    fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("Asia/Seoul") }.format(Date())

    fun ids(context: Context): IntArray {
      val manager = AppWidgetManager.getInstance(context)
      return manager.getAppWidgetIds(ComponentName(context, HomeWidgetProvider::class.java))
    }

    fun refresh(context: Context) {
      val ids = ids(context)
      if (ids.isNotEmpty()) draw(context, AppWidgetManager.getInstance(context), ids)
    }

    private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val now = today()
      val streak = if ((p.getString("aliveUntil", "") ?: "") >= now) p.getInt("streak", 0) else 0
      val topic = if (p.getString("day", "") == now) p.getString("topic", "") ?: "" else ""
      val done = topic.isNotEmpty() && p.getBoolean("done", false)
      val views = RemoteViews(context.packageName, R.layout.home_widget)
      views.setTextViewText(R.id.home_widget_streak, streak.toString())
      views.setTextViewText(R.id.home_widget_label, if (done) "오늘의 주제 · 완료" else "오늘의 주제")
      views.setTextViewText(R.id.home_widget_topic, topic.ifEmpty { "공부하러 가기" })
      views.setContentDescription(R.id.home_widget_root, "${streak}일 연속 공부, 오늘의 주제 ${topic.ifEmpty { "열어서 보기" }}")
      // 누르면 앱 열기 (테마 아이콘 별칭 중 켜진 것으로 열림)
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { intent ->
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val pending = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        views.setOnClickPendingIntent(R.id.home_widget_root, pending)
      }
      manager.updateAppWidget(ids, views)
    }
  }
}
