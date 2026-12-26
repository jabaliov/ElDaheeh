package io.github.jabaliov.eldaheeh.tv

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class Category(val id: String, val name: String, val color: Long)

val CATEGORIES = listOf(
    Category("history", "تاريخ وحضارات", 0xFFB4532A), Category("people", "سير وشخصيات", 0xFF7A3E8E),
    Category("war", "حروب وسياسة", 0xFF8E2F3C), Category("science", "فيزياء وفضاء ورياضيات", 0xFF2B4FA8),
    Category("body", "الجسم والطب", 0xFFC23B5E), Category("mind", "النفس والسلوك", 0xFF5B4BB5),
    Category("money", "اقتصاد وأعمال", 0xFF1F7A5C), Category("tech", "تقنية وهندسة", 0xFF24717F),
    Category("art", "فن وأدب وسينما", 0xFFA8416F), Category("nature", "أحياء وطبيعة", 0xFF4B7A2B),
    Category("society", "مجتمع وفلسفة ولغة", 0xFF8A6414), Category("sport", "رياضة", 0xFF2F6FB3),
    Category("food", "أكل وحياة يومية", 0xFFA85E16), Category("crime", "جريمة وغموض", 0xFF4A4F63),
    Category("misc", "منوعات", 0xFF5F6B66),
)

data class Episode(
    val id: String, val title: String, val source: String, val seconds: Int, val published: String, val category: String,
    val favorite: Boolean = false, val watched: Boolean = false, val position: Double = 0.0, val lastWatched: Long = 0, val updated: Long = 0,
)

data class Track(val id: String, val name: String, val hook: String, val episodes: List<String>)

private val FEEDS = listOf(
    Triple("kibreet", "PLRCzrSHS5u_HQuXr15gOMCIK-E-57A5vd", false),
    Triple("nma", "UUtJmfVv0a52Bu7BnJJtZXKw", true),
    Triple("da7ee7", "UUqW7G8SmyeEeQYzLOk5tdSg", false),
)
private const val DAHEEH = "الدح\u0651?يح"

class LibraryModel(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("eldaheeh", Context.MODE_PRIVATE)
    var episodes by mutableStateOf<List<Episode>>(emptyList()); private set
    val tracks: List<Track> = JSONArray(app.assets.open("tracks.json").bufferedReader().use { it.readText() }).let { a ->
        (0 until a.length()).map { a.getJSONObject(it) }.map { t -> Track(t.getString("id"), t.getString("name"), t.getString("hook"), t.getJSONArray("episodes").let { l -> (0 until l.length()).map(l::getString) }) }
    }
    var message by mutableStateOf("")
    var host by mutableStateOf(prefs.getString("host", "") ?: ""); private set
    var code by mutableStateOf(prefs.getString("code", "") ?: ""); private set
    var linked by mutableStateOf(false); private set
    val updater = Updater(app, viewModelScope)

    init {
        updater.check()
        viewModelScope.launch {
            episodes = withContext(Dispatchers.IO) { merge(readCatalog(), savedState()) }
            val fresh = withContext(Dispatchers.IO) { FEEDS.flatMap { (s, p, only) -> runCatching { feed(s, p, only) }.getOrDefault(emptyList()) } }
            val known = episodes.map { it.id }.toSet()
            val added = fresh.filter { it.id !in known }.distinctBy { it.id }
            if (added.isNotEmpty()) {
                episodes = merge((added + episodes).sortedByDescending { it.published }, savedState())
                message = if (added.size == 1) "حلقة جديدة: ${added[0].title}" else "نزلت ${added.size} حلقات جديدة"
            }
            if (host.isNotEmpty()) sync()
        }
    }

    private fun readCatalog(): List<Episode> {
        val raw = getApplication<Application>().assets.open("catalog.json").bufferedReader().use { it.readText() }
        return parse(JSONObject(raw).getJSONArray("episodes"))
    }

    private fun parse(a: JSONArray) = (0 until a.length()).map { a.getJSONObject(it) }.filter { it.optString("kind") == "episode" }.map {
        Episode(it.getString("id"), it.getString("title"), it.optString("source"), it.optInt("seconds"), it.optString("published"), it.optString("category", "misc"))
    }.sortedByDescending { it.published }

    private fun savedState() = JSONArray(prefs.getString("state", "[]"))

    private fun merge(list: List<Episode>, state: JSONArray): List<Episode> {
        val m = (0 until state.length()).map { state.getJSONObject(it) }.associateBy { it.getString("id") }
        return list.map { e ->
            val s = m[e.id] ?: return@map e
            if (s.optLong("updated") < e.updated) e
            else e.copy(favorite = s.optInt("favorite") == 1, watched = s.optInt("watched") == 1, position = s.optDouble("position", 0.0), lastWatched = s.optLong("last_watched"), updated = s.optLong("updated"))
        }
    }

    private fun state() = JSONArray().apply {
        episodes.filter { it.updated > 0 }.forEach {
            put(JSONObject().put("id", it.id).put("favorite", if (it.favorite) 1 else 0).put("watched", if (it.watched) 1 else 0)
                .put("position", it.position).put("last_watched", it.lastWatched).put("updated", it.updated))
        }
    }

    fun update(id: String, change: (Episode) -> Episode) {
        episodes = episodes.map { if (it.id == id) change(it).copy(updated = System.currentTimeMillis()) else it }
        prefs.edit().putString("state", state().toString()).apply()
        if (linked) sync(quiet = true)
    }

    fun link(newHost: String, newCode: String) {
        host = newHost.trim().removePrefix("http://").trimEnd('/')
        code = newCode.trim()
        prefs.edit().putString("host", host).putString("code", code).apply()
        sync()
    }

    fun sync(quiet: Boolean = false) = viewModelScope.launch {
        try {
            val merged = withContext(Dispatchers.IO) {
                val c = URL("http://$host/tv/state").openConnection() as HttpURLConnection
                c.connectTimeout = 5000; c.readTimeout = 10000; c.requestMethod = "POST"; c.doOutput = true
                c.setRequestProperty("authorization", "Bearer $code"); c.setRequestProperty("content-type", "application/json")
                c.outputStream.use { it.write(JSONObject().put("state", state()).toString().toByteArray()) }
                when (c.responseCode) {
                    200 -> JSONObject(c.inputStream.bufferedReader().readText()).getJSONArray("state")
                    401 -> error("رمز الربط غير صحيح. راجعه في إعدادات التطبيق على الكمبيوتر.")
                    429 -> error("محاولات كثيرة. انتظر دقيقة وجرّب مرة ثانية.")
                    else -> error("الكمبيوتر رد بخطأ ${c.responseCode}.")
                }
            }
            episodes = merge(episodes, merged)
            prefs.edit().putString("state", state().toString()).apply()
            linked = true
            if (!quiet) message = "تمت المزامنة مع الكمبيوتر"
        } catch (e: IllegalStateException) { linked = false; message = e.message ?: "" }
        catch (e: Exception) { if (!quiet) message = "ما وصلنا للكمبيوتر. تأكد أن تطبيق الدحيح شغال عليه وأنكم على نفس الشبكة." }
    }

    private fun feed(source: String, playlist: String, only: Boolean): List<Episode> {
        val xml = URL("https://www.youtube.com/feeds/videos.xml?playlist_id=$playlist").openConnection().apply { connectTimeout = 8000; readTimeout = 8000 }
            .getInputStream().bufferedReader().use { it.readText() }
        return Regex("<entry>(.*?)</entry>", RegexOption.DOT_MATCHES_ALL).findAll(xml).mapNotNull { m ->
            val e = m.groupValues[1]
            fun g(r: String) = Regex(r, RegexOption.DOT_MATCHES_ALL).find(e)?.groupValues?.get(1)
            val id = g("<yt:videoId>(.*?)<") ?: return@mapNotNull null
            val raw = (g("<title>(.*?)</title>") ?: "").replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
            if (e.contains("/shorts/") || (only && !Regex(DAHEEH).containsMatchIn(raw))) return@mapNotNull null
            val title = raw.replace(Regex("^\\s*$DAHEEH\\s*[|\\-–:]+\\s*"), "").replace(Regex("\\s*[|\\-–]+\\s*$DAHEEH\\s*$"), "").trim()
            Episode(id, title, source, 0, (g("<published>(.*?)<") ?: "").take(10), "misc")
        }.toList()
    }
}
