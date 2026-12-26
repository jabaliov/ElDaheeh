package io.github.jabaliov.eldaheeh.tv

import android.app.Application
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** يتأكد من آخر إصدار في GitHub، وينزّله ويثبّته. أندرويد يرفض أي ملف توقيعه غير توقيع التطبيق. */
class Updater(private val app: Application, private val scope: CoroutineScope) {
    enum class Phase { Ready, Permission, Downloading, Installing, Failed }
    data class Release(val version: String, val url: String, val size: Int, val sha256: String)

    var release by mutableStateOf<Release?>(null); private set
    var phase by mutableStateOf(Phase.Ready); private set
    var percent by mutableStateOf(0); private set
    var error by mutableStateOf(""); private set
    /** صفحة التحديث مفتوحة */
    var showing by mutableStateOf(false); private set

    private val prefs = app.getSharedPreferences("eldaheeh", Context.MODE_PRIVATE)
    private val action = "${app.packageName}.INSTALLED"
    val busy get() = phase == Phase.Downloading || phase == Phase.Installing

    init {
        ContextCompat.registerReceiver(app, object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) = result(i)
        }, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    fun check() = scope.launch {
        val found = withContext(Dispatchers.IO) { runCatching { latest() }.getOrNull() } ?: return@launch
        val mine = app.packageManager.getPackageInfo(app.packageName, 0).versionName ?: return@launch
        if (!newer(found.version, mine)) return@launch
        release = found
        if (prefs.getString("later", "") != found.version) showing = true
    }

    fun open() { showing = true }
    fun later() {
        release?.let { prefs.edit().putString("later", it.version).apply() }
        showing = false
    }

    fun install(ctx: Context) {
        val r = release ?: return
        if (busy) return
        if (Build.VERSION.SDK_INT >= 26 && !app.packageManager.canRequestPackageInstalls()) {
            phase = Phase.Permission
            val uri = Uri.parse("package:${app.packageName}")
            for (i in listOf(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, uri), Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES), Intent(Settings.ACTION_SECURITY_SETTINGS), Intent(Settings.ACTION_SETTINGS)))
                try { ctx.startActivity(i); return } catch (_: ActivityNotFoundException) { } catch (_: SecurityException) { }
            return
        }
        scope.launch {
            try {
                phase = Phase.Downloading; percent = 0; error = ""
                val apk = withContext(Dispatchers.IO) { download(r) }
                phase = Phase.Installing
                withContext(Dispatchers.IO) { commit(apk) }
            } catch (e: IllegalStateException) { fail(e.message ?: "")
            } catch (_: Exception) { fail("انقطع التحميل. تأكد من الإنترنت وجرّب مرة ثانية.") }
        }
    }

    /** رجع المستخدم من إعدادات السماح بالتثبيت */
    fun resumed(ctx: Context) {
        if (phase != Phase.Permission) return
        if (Build.VERSION.SDK_INT < 26 || app.packageManager.canRequestPackageInstalls()) { phase = Phase.Ready; install(ctx) }
    }

    private fun fail(m: String) { error = m; phase = Phase.Failed }

    private fun latest(): Release? {
        val c = URL(feed).openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000; c.useCaches = false
        if (c.responseCode != 200) return null
        val j = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
        val tv = j.optJSONObject("tv") ?: return null
        val version = j.getString("version"); val file = tv.getString("file"); val sha = tv.getString("sha256"); val size = tv.getInt("size")
        if (!Regex("\\d+\\.\\d+\\.\\d+").matches(version) || !Regex("[\\w.-]+").matches(file) || size !in 1..100_000_000) return null
        val base = feed.replace(Regex("latest/download/[^/]*$"), "download/v$version/").replace(Regex("[^/]*$"), "")
        return Release(version, base + file, size, sha)
    }

    private suspend fun download(r: Release): File {
        val out = File(app.cacheDir, "update.apk")
        val hash = MessageDigest.getInstance("SHA-256")
        val c = URL(r.url).openConnection() as HttpURLConnection
        c.connectTimeout = 15000; c.readTimeout = 30000
        check(c.responseCode == 200) { "ما قدرنا ننزّل التحديث. جرّب بعد شوي." }
        var done = 0
        c.inputStream.use { input -> out.outputStream().use { o ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buf); if (n < 0) break
                o.write(buf, 0, n); hash.update(buf, 0, n); done += n
                check(done <= r.size) { "ملف التحديث ما طابق بصمته، فما ثبّتناه." }
                val p = (done * 100L / r.size).toInt()
                if (p != percent) withContext(Dispatchers.Main) { percent = p }
            }
        } }
        check(hash.digest().joinToString("") { "%02x".format(it) } == r.sha256) { "ملف التحديث ما طابق بصمته، فما ثبّتناه. جرّب مرة ثانية." }
        return out
    }

    private fun commit(apk: File) {
        val installer = app.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(app.packageName)
            // من أندرويد 12، التطبيق يقدر يحدّث نفسه بدون سؤال ثاني
            if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { s ->
            s.openWrite("app", 0, apk.length()).use { o -> apk.inputStream().use { it.copyTo(o) }; s.fsync(o) }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            s.commit(PendingIntent.getBroadcast(app, id, Intent(action).setPackage(app.packageName), flags).intentSender)
        }
    }

    private fun result(i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION") val ask = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                try { app.startActivity(ask!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { fail("ما قدرنا نفتح شاشة التثبيت. ثبّت النسخة من Downloader.") }
            }
            PackageInstaller.STATUS_SUCCESS -> { }
            PackageInstaller.STATUS_FAILURE_ABORTED -> phase = Phase.Ready
            PackageInstaller.STATUS_FAILURE_STORAGE -> fail("مساحة التلفزيون ما تكفي. فضّي شوي وجرّب مرة ثانية.")
            PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> fail("التلفزيون رفض النسخة الجديدة. احذف التطبيق وثبّته من Downloader.")
            else -> fail("ما كمل التثبيت. جرّب مرة ثانية.")
        }
    }

    companion object {
        /** يتغير في نسخة الاختبار فقط */
        var feed = "https://github.com/jabaliov/ElDaheeh/releases/latest/download/latest.json"

        fun newer(a: String, b: String): Boolean {
            fun n(v: String): List<Int>? = v.split('.').mapNotNull { it.toIntOrNull() }.takeIf { it.size == 3 }
            val x = n(a) ?: return false; val y = n(b) ?: return false
            val i = x.indices.firstOrNull { x[it] != y[it] } ?: return false
            return x[i] > y[i]
        }
    }
}
