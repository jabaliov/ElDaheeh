package io.github.jabaliov.eldaheeh.tv

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.*
import coil.compose.AsyncImage
import kotlinx.coroutines.delay

private val Board = Color(0xFF16241F)
private val Sheet = Color(0xFF1E322A)
private val Chalk = Color(0xFFEEF4EA)
private val Soft = Color(0xFFA5B9AE)
private val Red = Color(0xFFEC7A6C)
private val Yellow = Color(0xFFF5D75F)
private val Label = Color(0xFFFFFDF4)
private val LabelInk = Color(0xFF18244A)
private val Alexandria = FontFamily(Font(R.font.alexandria_regular), Font(R.font.alexandria_semibold, FontWeight.SemiBold), Font(R.font.alexandria_bold, FontWeight.Bold))

/** أغلفة نصية بدل صور يوتيوب، تستخدمها لقطات الشرح */
private var textCovers = false

class MainActivity : ComponentActivity() {
    private val model: LibraryModel by viewModels()
    override fun onResume() { super.onResume(); model.updater.resumed(this) }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        textCovers = intent.getBooleanExtra("text_covers", false)
        if (BuildConfig.DEBUG) intent.getStringExtra("update_feed")?.let { Updater.feed = it }
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Yellow, onPrimary = Board, surface = Board, onSurface = Chalk, background = Board, onBackground = Chalk)) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalContentColor provides Chalk, LocalTextStyle provides TextStyle(fontFamily = Alexandria)) { App(model) }
            }
        }
    }
}

private enum class Page(val label: String) { Home("الرئيسية"), Tracks("مسارات"), Favorites("المفضلة"), Search("البحث"), Link("ربط الكمبيوتر") }

@Composable
private fun App(model: LibraryModel) {
    var page by remember { mutableStateOf(Page.Home) }
    var open by remember { mutableStateOf<String?>(null) }
    var track by remember { mutableStateOf<Track?>(null) }
    val episode = model.episodes.find { it.id == open }
    val up = model.updater
    // ما نقاطع حلقة مفتوحة أو تصفّح
    if (up.showing && open == null && track == null) return UpdatePage(up)
    BackHandler(enabled = open != null || track != null || page != Page.Home) { if (open != null) open = null else if (track != null) track = null else page = Page.Home }

    Row(Modifier.fillMaxSize().background(Board)) {
        Column(Modifier.width(190.dp).fillMaxHeight().padding(start = 40.dp, top = 32.dp, end = 14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(Modifier.padding(bottom = 18.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                androidx.compose.foundation.Image(painterResource(R.mipmap.ic_launcher), null, Modifier.size(38.dp))
                Column {
                    Text("الدحيح", fontSize = 23.sp, fontWeight = FontWeight.Bold, lineHeight = 32.sp)
                    Text("مكتبة غير رسمية", color = Soft, fontSize = 11.sp, lineHeight = 15.sp)
                }
            }
            Page.entries.forEach { p ->
                Surface(
                    onClick = { open = null; track = null; page = p }, modifier = Modifier.fillMaxWidth(), shape = ClickableSurfaceDefaults.shape(RoundedCornerShape(6.dp)),
                    colors = ClickableSurfaceDefaults.colors(containerColor = if (page == p) Sheet else Color.Transparent, contentColor = if (page == p) Chalk else Soft, focusedContainerColor = Yellow, focusedContentColor = Board),
                    scale = ClickableSurfaceDefaults.scale(focusedScale = 1f),
                ) { Text(p.label, Modifier.padding(horizontal = 12.dp, vertical = 9.dp), fontSize = 16.sp) }
            }
            up.release?.let { r ->
                Spacer(Modifier.weight(1f))
                Action("حدّث إلى ${r.version}", Modifier.fillMaxWidth().padding(bottom = 28.dp), 0) { open = null; track = null; up.open() }
            }
        }
        // خط الهامش المزدوج
        Box(Modifier.width(5.dp).fillMaxHeight().drawBehind {
            drawLine(Red, Offset(1f, 0f), Offset(1f, size.height), 1.5.dp.toPx())
            drawLine(Red, Offset(size.width, 0f), Offset(size.width, size.height), 1.5.dp.toPx())
        })
        Box(Modifier.weight(1f).fillMaxHeight()) {
            when {
                episode != null -> Details(episode, model)
                track != null -> TrackPage(track!!, model.episodes) { open = it.id }
                page == Page.Home -> Home(model.episodes, model.tracks, { track = it }) { open = it.id }
                page == Page.Tracks -> TracksPage(model.tracks, model.episodes) { track = it }
                page == Page.Favorites -> Favorites(model.episodes.filter { it.favorite }) { open = it.id }
                page == Page.Search -> Search(model.episodes) { open = it.id }
                else -> LinkPage(model)
            }
            if (model.message.isNotEmpty()) {
                LaunchedEffect(model.message) { delay(6000); model.message = "" }
                Text(model.message, Modifier.align(Alignment.BottomStart).padding(28.dp).background(Chalk, RoundedCornerShape(6.dp)).padding(horizontal = 18.dp, vertical = 10.dp), color = Board, fontSize = 15.sp)
            }
        }
    }
}

@Composable
private fun UpdatePage(up: Updater) {
    val ctx = LocalContext.current
    val r = up.release ?: return
    val focus = remember { FocusRequester() }
    BackHandler { if (!up.busy) up.later() }
    LaunchedEffect(up.busy) { if (!up.busy) runCatching { focus.requestFocus() } }
    Row(Modifier.fillMaxSize().background(Board).padding(horizontal = 72.dp), horizontalArrangement = Arrangement.spacedBy(48.dp), verticalAlignment = Alignment.CenterVertically) {
        androidx.compose.foundation.Image(painterResource(R.mipmap.ic_launcher), null, Modifier.size(190.dp))
        Column(Modifier.widthIn(max = 560.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(when (up.phase) { Updater.Phase.Downloading -> "ينزّل ${up.percent}%"; Updater.Phase.Installing -> "يثبّت النسخة الجديدة"; Updater.Phase.Permission -> "باقي إذن واحد"; else -> "نزلت نسخة ${r.version}" }, fontSize = 34.sp, fontWeight = FontWeight.Bold, lineHeight = 48.sp)
            Text(
                when (up.phase) {
                    Updater.Phase.Downloading -> "خل التطبيق مفتوح لين يخلص."
                    Updater.Phase.Installing -> "ممكن يقفل التطبيق لحظة. افتحه من جديد وتلقاه محدّث."
                    Updater.Phase.Permission -> "فعّل «الدحيح» في شاشة الإعدادات، وارجع هنا. نطلبه مرة وحدة فقط."
                    Updater.Phase.Failed -> up.error
                    else -> "تتثبّت بضغطة، ومفضلتك واللي شفته تبقى مكانها."
                }, color = Soft, fontSize = 18.sp, lineHeight = 29.sp,
            )
            if (up.phase == Updater.Phase.Downloading) Box(Modifier.fillMaxWidth().height(6.dp).background(Sheet, RoundedCornerShape(3.dp))) { Box(Modifier.fillMaxWidth(up.percent / 100f).fillMaxHeight().background(Yellow, RoundedCornerShape(3.dp))) }
            if (!up.busy) Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Action(when (up.phase) { Updater.Phase.Permission -> "كمّل التحديث"; Updater.Phase.Failed -> "جرّب مرة ثانية"; else -> "حدّث الآن" }, Modifier.focusRequester(focus)) { up.install(ctx) }
                Action("بعدين", min = 130) { up.later() }
            }
        }
    }
}

@Composable
private fun Home(all: List<Episode>, tracks: List<Track>, onTrack: (Track) -> Unit, onOpen: (Episode) -> Unit) {
    if (all.isEmpty()) return
    val resume = remember(all) { all.filter { it.lastWatched > 0 && !it.watched }.sortedByDescending { it.lastWatched } }
    val lead = resume.firstOrNull() ?: all.firstOrNull { !it.watched } ?: all.first()
    val rows = remember(all) {
        buildList {
            add("بدأتها وما خلصتها" to resume.drop(1).take(20))
            add("آخر الحلقات" to all.take(20))
            CATEGORIES.filter { it.id != "misc" }.forEach { c -> add(c.name to all.filter { it.category == c.id && !it.watched }.take(30)) }
        }.filter { it.second.isNotEmpty() }
    }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    LazyColumn(contentPadding = PaddingValues(top = 32.dp, bottom = 48.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
        item(key = "lead") {
            Row(Modifier.padding(start = 28.dp, end = 48.dp), horizontalArrangement = Arrangement.spacedBy(28.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1.1f).aspectRatio(16f / 9f)) { Cover(lead, 24) {} }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    val left = lead.seconds - lead.position.toInt()
                    Text(if (lead.position > 30 && lead.seconds > 0) "باقي ${minutes(left)} وتخلصها" else if (resume.isNotEmpty()) "كمّل حلقتك" else "آخر حلقة نزلت", fontSize = 32.sp, fontWeight = FontWeight.Bold, lineHeight = 44.sp)
                    Text(lead.title, color = Soft, fontSize = 16.sp, lineHeight = 25.sp, maxLines = 3)
                    Action("افتح الحلقة", Modifier.focusRequester(focus)) { onOpen(lead) }
                }
            }
        }
        item(key = "tracks") {
            Column {
                Text("مسارات", Modifier.padding(start = 28.dp, bottom = 10.dp), fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                LazyRow(contentPadding = PaddingValues(start = 28.dp, end = 48.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    items(tracks, key = { it.id }) { t -> Book(t, all, Modifier.width(210.dp)) { onTrack(t) } }
                }
            }
        }
        items(rows, key = { it.first }) { (title, list) ->
            Column {
                Text(title, Modifier.padding(start = 28.dp, bottom = 10.dp), fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                LazyRow(contentPadding = PaddingValues(start = 28.dp, end = 48.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    items(list, key = { it.id }) { Tile(it, Modifier.width(210.dp)) { onOpen(it) } }
                }
            }
        }
    }
}

private fun minutes(s: Int): String { val m = (s / 60).coerceAtLeast(1); return when (m) { 1 -> "دقيقة"; 2 -> "دقيقتان"; in 3..10 -> "$m دقائق"; else -> if (m % 100 in 3..10) "$m دقائق" else "$m دقيقة" } }

/** كراسة بملصق، نفس شكل المسارات على الكمبيوتر */
@Composable
private fun Book(t: Track, all: List<Episode>, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val list = remember(all) { t.episodes.mapNotNull { id -> all.find { it.id == id } } }
    if (list.isEmpty()) return
    val done = list.count { it.watched }
    val c = color(list.first { it.id == t.episodes.firstOrNull { id -> list.any { e -> e.id == id } } })
    Surface(
        onClick = onClick, modifier = modifier.height(176.dp), shape = ClickableSurfaceDefaults.shape(RoundedCornerShape(6.dp)),
        colors = ClickableSurfaceDefaults.colors(containerColor = c, contentColor = Color.White, focusedContainerColor = c, focusedContentColor = Color.White),
        border = ClickableSurfaceDefaults.border(focusedBorder = Border(androidx.compose.foundation.BorderStroke(3.dp, Yellow))), scale = ClickableSurfaceDefaults.scale(focusedScale = 1.05f),
    ) {
        Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.fillMaxWidth().background(Label, RoundedCornerShape(4.dp)).padding(10.dp)) {
                Text(t.name, color = LabelInk, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, lineHeight = 23.sp, maxLines = 2)
                Text(t.hook, color = Color(0xFF505C84), fontSize = 12.sp, lineHeight = 18.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(if (done > 0) "شفت $done من ${list.size}" else "${list.size} حلقات", fontSize = 12.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { list.forEach { e -> Box(Modifier.weight(1f).height(4.dp).background(Color.White.copy(alpha = if (e.watched) 1f else .35f), RoundedCornerShape(2.dp))) } }
            }
        }
    }
}

@Composable
private fun TracksPage(tracks: List<Track>, all: List<Episode>, onTrack: (Track) -> Unit) = Column(Modifier.padding(top = 32.dp)) {
    Text("مسارات", Modifier.padding(start = 28.dp, bottom = 14.dp), fontSize = 26.sp, fontWeight = FontWeight.Bold)
    LazyVerticalGrid(GridCells.Fixed(3), contentPadding = PaddingValues(start = 28.dp, end = 48.dp, top = 8.dp, bottom = 48.dp), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        items(tracks, key = { it.id }) { t -> Book(t, all) { onTrack(t) } }
    }
}

@Composable
private fun TrackPage(t: Track, all: List<Episode>, onOpen: (Episode) -> Unit) = Column(Modifier.padding(top = 32.dp)) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(t.id) { runCatching { focus.requestFocus() } }
    Text(t.name, Modifier.padding(start = 28.dp), fontSize = 26.sp, fontWeight = FontWeight.Bold, lineHeight = 40.sp)
    Text(t.hook, Modifier.padding(start = 28.dp, top = 4.dp, bottom = 14.dp), color = Soft, fontSize = 15.sp, lineHeight = 24.sp)
    Box(Modifier.focusRequester(focus)) { Tiles(remember(all) { t.episodes.mapNotNull { id -> all.find { it.id == id } } }, onOpen) }
}

@Composable
private fun Tile(e: Episode, modifier: Modifier = Modifier, onClick: () -> Unit) {
    var photo by remember(e.id) { mutableStateOf(false) }
    Column(modifier.alpha(if (e.watched) 0.6f else 1f)) {
        Surface(
            onClick = onClick, modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f), shape = ClickableSurfaceDefaults.shape(RoundedCornerShape(5.dp)),
            colors = ClickableSurfaceDefaults.colors(containerColor = color(e), focusedContainerColor = color(e)),
            border = ClickableSurfaceDefaults.border(focusedBorder = Border(androidx.compose.foundation.BorderStroke(3.dp, Yellow))),
            scale = ClickableSurfaceDefaults.scale(focusedScale = 1.05f),
        ) { Cover(e, 15) { photo = true } }
        // الغلاف النصي فيه العنوان، فما نكرره تحته
        if (photo) Text(e.title, Modifier.padding(top = 8.dp), fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 20.sp)
    }
}

private fun color(e: Episode) = Color((CATEGORIES.find { it.id == e.category } ?: CATEGORIES.last()).color)

/** غلاف نصي يبان لحد ما تتحمّل الصورة، ويبقى إذا ما فيه نت */
@Composable
private fun Cover(e: Episode, size: Int, onPhoto: () -> Unit) {
    Box(Modifier.fillMaxSize().background(color(e))) {
        Text(e.title, Modifier.padding((size * 0.9f).dp), color = Color.White, fontSize = size.sp, fontWeight = FontWeight.Bold, lineHeight = (size * 1.4f).sp, maxLines = 4, overflow = TextOverflow.Ellipsis)
        if (!textCovers) AsyncImage("https://i.ytimg.com/vi/${e.id}/mqdefault.jpg", null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, onSuccess = { onPhoto() })
        if (e.seconds > 0) Text(clock(e.seconds), Modifier.align(Alignment.BottomEnd).padding(6.dp).background(Color(0xC7000000), RoundedCornerShape(3.dp)).padding(horizontal = 6.dp, vertical = 1.dp), color = Color.White, fontSize = 12.sp)
    }
}

private fun clock(s: Int) = if (s >= 3600) "%d:%02d:%02d".format(java.util.Locale.ROOT, s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(java.util.Locale.ROOT, s / 60, s % 60)

@Composable
private fun Details(e: Episode, model: LibraryModel) {
    val ctx = LocalContext.current
    val focus = remember { FocusRequester() }
    LaunchedEffect(e.id) { focus.requestFocus() }
    Row(Modifier.fillMaxSize().padding(start = 32.dp, end = 48.dp), horizontalArrangement = Arrangement.spacedBy(32.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1.15f).aspectRatio(16f / 9f)) { Cover(e, 28) {} }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(e.title, fontSize = 28.sp, fontWeight = FontWeight.Bold, lineHeight = 38.sp)
            Text(CATEGORIES.find { it.id == e.category }?.name ?: "", color = Soft, fontSize = 15.sp)
            fun start(at: Int) {
                model.update(e.id) { it.copy(lastWatched = System.currentTimeMillis()) }
                if (!play(ctx, e.id, at)) model.message = "ثبّت تطبيق يوتيوب على التلفزيون عشان تشتغل الحلقة."
            }
            val at = e.position.toInt()
            Action(if (at > 30) "كمّل من ${clock(at)}" else "شغّل في يوتيوب", Modifier.focusRequester(focus)) { start(if (at > 30) at else 0) }
            if (at > 30) Action("من البداية") { start(0) }
            Action(if (e.favorite) "أزلها من المفضلة" else "أضف للمفضلة") { model.update(e.id) { it.copy(favorite = !it.favorite) } }
            Action(if (e.watched) "علّمها كغير مشاهَدة" else "علّمها كمشاهَدة") { model.update(e.id) { it.copy(watched = !it.watched, position = 0.0) } }
        }
    }
}

@Composable
private fun Action(label: String, modifier: Modifier = Modifier, min: Int = 230, onClick: () -> Unit) = Surface(
    onClick = onClick, modifier = modifier.widthIn(min = min.dp), shape = ClickableSurfaceDefaults.shape(RoundedCornerShape(6.dp)),
    colors = ClickableSurfaceDefaults.colors(containerColor = Sheet, contentColor = Chalk, focusedContainerColor = Yellow, focusedContentColor = Board),
    scale = ClickableSurfaceDefaults.scale(focusedScale = 1.02f),
) { Text(label, Modifier.padding(horizontal = 18.dp, vertical = 11.dp), fontSize = 16.sp, fontWeight = FontWeight.Medium) }

/** يفتح تطبيق يوتيوب الرسمي بحساب صاحب التلفزيون، فاشتراك Premium يشتغل كالعادة */
private fun play(ctx: Context, id: String, at: Int): Boolean {
    val uri = Uri.parse("https://www.youtube.com/watch?v=$id" + if (at > 0) "&t=${at}s" else "")
    for (pkg in listOf("com.google.android.youtube.tv", "com.google.android.youtube", null)) {
        try { ctx.startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage(pkg)); return true } catch (_: ActivityNotFoundException) { }
    }
    return false
}

@Composable
private fun Favorites(list: List<Episode>, onOpen: (Episode) -> Unit) = Column(Modifier.padding(top = 32.dp)) {
    Text("المفضلة", Modifier.padding(start = 28.dp, bottom = 14.dp), fontSize = 26.sp, fontWeight = FontWeight.Bold)
    if (list.isEmpty()) Text("افتح أي حلقة واضغط «أضف للمفضلة»، وتلقاها هنا.", Modifier.padding(start = 28.dp), color = Soft, fontSize = 16.sp)
    else Tiles(list, onOpen)
}

@Composable
private fun Tiles(list: List<Episode>, onOpen: (Episode) -> Unit) = LazyVerticalGrid(
    GridCells.Fixed(3), contentPadding = PaddingValues(start = 28.dp, end = 48.dp, top = 8.dp, bottom = 48.dp),
    horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(20.dp),
) { items(list, key = { it.id }) { Tile(it) { onOpen(it) } } }

private fun norm(s: String) = s.replace(Regex("[\\u064B-\\u065F\\u0670\\u0640]"), "").replace(Regex("[أإآ]"), "ا").replace('ى', 'ي').replace('ة', 'ه').lowercase()

@Composable
private fun Search(all: List<Episode>, onOpen: (Episode) -> Unit) = Column(Modifier.padding(top = 32.dp)) {
    var q by remember { mutableStateOf("") }
    Field(q, { q = it }, "اكتب كلمة من عنوان الحلقة", Modifier.padding(start = 28.dp, end = 48.dp, bottom = 14.dp).fillMaxWidth())
    val list = remember(q, all) { val w = norm(q).split(' ').filter { it.isNotBlank() }; if (w.isEmpty()) emptyList() else all.filter { e -> val t = norm(e.title); w.all { it in t } }.take(60) }
    if (q.isNotBlank() && list.isEmpty()) Text("ما لقينا «$q» في العناوين.", Modifier.padding(start = 28.dp), color = Soft, fontSize = 16.sp)
    Tiles(list, onOpen)
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier = Modifier, type: KeyboardType = KeyboardType.Text) {
    var focused by remember { mutableStateOf(false) }
    BasicTextField(
        value, onChange, modifier.onFocusChanged { focused = it.isFocused }.background(Sheet, RoundedCornerShape(6.dp)).border(2.dp, if (focused) Yellow else Color.Transparent, RoundedCornerShape(6.dp)).padding(horizontal = 16.dp, vertical = 12.dp),
        textStyle = TextStyle(color = Chalk, fontSize = 18.sp, fontFamily = Alexandria), singleLine = true, cursorBrush = SolidColor(Yellow), keyboardOptions = KeyboardOptions(keyboardType = type),
        decorationBox = { inner -> Box { if (value.isEmpty()) Text(hint, color = Soft, fontSize = 18.sp); inner() } },
    )
}

@Composable
private fun LinkPage(model: LibraryModel) = Column(Modifier.padding(start = 28.dp, top = 32.dp, end = 48.dp).widthIn(max = 520.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
    var host by remember { mutableStateOf(model.host) }
    var code by remember { mutableStateOf(model.code) }
    Text("ربط الكمبيوتر", fontSize = 26.sp, fontWeight = FontWeight.Bold)
    Text("افتح تطبيق الدحيح على الكمبيوتر، ومن الإعدادات شغّل «الربط مع تطبيق Android TV»، واكتب العنوان والرمز هنا.", color = Soft, fontSize = 16.sp, lineHeight = 25.sp)
    Field(host, { host = it }, "العنوان، مثل 192.168.1.20:4748", Modifier.fillMaxWidth(), KeyboardType.Uri)
    Field(code, { code = it }, "رمز الربط", Modifier.fillMaxWidth(), KeyboardType.Number)
    Action(if (model.linked) "زامن الآن" else "اربط") { if (host.isNotBlank() && code.isNotBlank()) model.link(host, code) else model.message = "اكتب العنوان والرمز أولاً." }
}
