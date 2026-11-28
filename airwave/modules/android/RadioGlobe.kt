package exact.app

import android.app.Activity
import android.content.Context
import android.graphics.*
import android.view.Choreographer
import android.view.View
import kotlin.math.*

/** The native surface owns its vsync loop; updates to a coast line never re-evaluate the radio screen. */
internal class RadioGlobe(context: Context) : View(context), Choreographer.FrameCallback {
    private val atlas = GlobeAtlas(context)
    private val mesh = GlobeMesh()
    private val projection = Projection()
    private val mapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val density = resources.displayMetrics.density
    private var dark = false
    private var search = false
    private var still = false
    private var station = ""
    private var country = ""
    private var label = ""
    private var precise = false
    private var marker: Location? = null
    private var shape: GlobeAtlas.Country? = null
    private var lon = 20.0
    private var lat = 18.0
    private var vx = 0.0
    private var vy = 0.0
    private var last = 0.0
    private var fade = 1f
    private var posted = false
    private var previousRate: Float? = null
    private var shade: Shader? = null
    private var landing: Landing? = null
    private data class Landing(val start: Double, val duration: Double, val lon: Double, val lat: Double,
                               val dx: Double, val dy: Double, val vx: Double, val vy: Double)

    private fun now() = System.nanoTime() * 1e-9
    private fun wrap(angle: Double) = ((angle + 180) % 360 + 360) % 360 - 180

    fun bind(words: Map<String, String>) {
        val t = now()
        if (last > 0) advance(t)
        val wasSearch = search
        val previousStation = station
        val previousTarget = marker
        search = words["search"] == "yes"
        still = words["still"] == "yes"
        station = words["station"].orEmpty()
        label = words["label"].orEmpty()
        val code = words["country"].orEmpty()
        if (code != country) { country = code; shape = atlas.country(code) }
        val latitude = words["lat"]?.toDoubleOrNull()
        val longitude = words["lon"]?.toDoubleOrNull()
        precise = latitude != null && longitude != null
        marker = if (latitude != null && longitude != null) Location(latitude, longitude) else atlas.location("capitals", code)
        val target = marker ?: atlas.location("views", code)
        val night = words["theme"] == "dark"
        if (dark != night) { dark = night; shade = null }
        mapPaint.shader = atlas.texture(dark)
        if (search || station.isEmpty()) landing = null
        if (still) {
            landing = null
            vx = 0.0; vy = 0.0
        }
        if (!search && target != null && station.isNotEmpty() &&
            (still || previousStation != station || wasSearch || previousTarget != marker)) {
            if (still || (previousStation.isEmpty() && !wasSearch)) {
                lon = target.lon; lat = target.lat
                vx = 0.0; vy = 0.0; landing = null
            } else {
                val dx = wrap(target.lon - lon); val dy = target.lat - lat
                landing = Landing(t, .5 + 1.3 * max(abs(dx), abs(dy)) / 180, lon, lat, dx, dy, vx, vy)
            }
        }
        fade = if (landing == null) 1f else fade
        if (landing?.start == t) fade = 0f
        last = t
        invalidate()
        schedule()
    }

    // Same elapsed-time curves as globe-camera.ts. Bind advances the old curve before replacing it.
    private fun advance(t: Double) {
        val dt = (t - last).coerceIn(0.0, .12)
        last = max(t, last)
        if (still) return
        val a = landing
        if (search) {
            val remaining = exp(-dt / .08)
            lon = wrap(lon + 45 * dt + (vx - 45) * .08 * (1 - remaining))
            lat += vy * .08 * (1 - remaining)
            vx = 45 + (vx - 45) * remaining; vy *= remaining
        } else if (a != null) {
            val u = ((t - a.start) / a.duration).coerceIn(0.0, 1.0)
            val elapsed = u * a.duration
            val rest = 1 - u
            val decay = exp(-elapsed / .285)
            val carry = elapsed * decay * rest * rest
            val carryRate = decay * ((1 - elapsed / .285) * rest * rest - 2 * u * rest)
            val eased = u * u * (3 - 2 * u)
            val rate = 6 * u * rest / a.duration
            lon = wrap(a.lon + a.dx * eased + a.vx * carry)
            lat = (a.lat + a.dy * eased + a.vy * carry).coerceIn(-90.0, 90.0)
            vx = a.dx * rate + a.vx * carryRate; vy = a.dy * rate + a.vy * carryRate
            val reveal = ((u - .72) / .28).coerceIn(0.0, 1.0)
            fade = (reveal * reveal * (3 - 2 * reveal)).toFloat()
            if (u == 1.0) landing = null
        } else if (moving()) {
            val remaining = exp(-dt / .285)
            lon = wrap(lon + vx * .285 * (1 - remaining))
            lat = (lat + vy * .285 * (1 - remaining)).coerceIn(-90.0, 90.0)
            vx *= remaining; vy *= remaining
            if (hypot(vx, vy) <= 2.5) { vx = 0.0; vy = 0.0 }
        }
    }

    private fun moving() = !still && (search || landing != null || hypot(vx, vy) > 2.5)
    private fun schedule() {
        val active = isAttachedToWindow && windowVisibility == VISIBLE && moving()
        requestRate(active)
        if (active == posted) return
        posted = active
        if (active) Choreographer.getInstance().postFrameCallback(this)
        else Choreographer.getInstance().removeFrameCallback(this)
    }
    override fun doFrame(frameTimeNanos: Long) {
        posted = false
        advance(frameTimeNanos * 1e-9)
        invalidate()
        schedule()
    }
    private fun requestRate(active: Boolean) {
        val window = (context as? Activity)?.window ?: return
        if (active == (previousRate != null)) return
        val attributes = window.attributes
        if (active) {
            val screen = display ?: return
            val mode = screen.mode
            val rate = screen.supportedModes.filter { it.physicalWidth == mode.physicalWidth && it.physicalHeight == mode.physicalHeight }
                .maxOfOrNull { it.refreshRate } ?: return
            previousRate = attributes.preferredRefreshRate
            attributes.preferredRefreshRate = min(120f, rate)
        } else {
            attributes.preferredRefreshRate = previousRate ?: return
            previousRate = null
        }
        window.attributes = attributes
    }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); last = now(); schedule() }
    override fun onWindowVisibilityChanged(visibility: Int) { super.onWindowVisibilityChanged(visibility); schedule() }
    override fun onDetachedFromWindow() {
        Choreographer.getInstance().removeFrameCallback(this)
        posted = false; requestRate(false)
        super.onDetachedFromWindow()
    }
    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) { shade = null }

    override fun onDraw(c: Canvas) {
        val halfWidth = width / (2 * density)
        val halfHeight = height / (2 * density)
        val r = min(halfWidth, halfHeight) - 9
        if (r <= 0) return
        c.save()
        c.scale(density, density)
        c.translate(halfWidth, halfHeight)
        projection.orient(lon, lat, r)
        mesh.draw(c, mapPaint, projection)
        drawCountry(c, r)
        val shadow = shade ?: RadialGradient(-.42f*r, -.44f*r, r*1.55f,
            intArrayOf(if (dark) 0x4574bfd9 else 0x408ed2e8, 0x00245372,
                if (dark) 0x6e061c30 else 0x6e072543), floatArrayOf(0f,.55f,1f), Shader.TileMode.CLAMP).also { shade = it }
        paint.style = Paint.Style.FILL; paint.color = Color.WHITE; paint.shader = shadow
        c.drawCircle(0f, 0f, r, paint)
        paint.shader = null
        if (!search && station.isNotEmpty() && fade > 0) drawLocator(c, halfWidth, halfHeight)
        c.restore()
    }

    private var smallCountry = true
    private fun drawCountry(c: Canvas, r: Float) {
        smallCountry = true
        val polygons = shape ?: return
        if (search || station.isEmpty()) return
        var minX = r; var maxX = -r; var minY = r; var maxY = -r
        for (fill in listOf(true, false)) {
            path.rewind()
            for (ring in if (fill) polygons.fills else polygons.outlines) {
                var pen = false
                var visible = false
                // A fully hidden fill must not trace the back of the globe onto its rim.
                if (fill) {
                    for (i in ring.indices step 3) {
                        projection.project(ring[i], ring[i+1], ring[i+2])
                        if (projection.z > 0) { visible = true; break }
                    }
                    if (!visible) continue
                }
                for (i in ring.indices step 3) {
                    projection.project(ring[i], ring[i+1], ring[i+2])
                    var x = projection.x; var y = projection.y
                    if (projection.z < 0) {
                        if (!fill) { pen = false; continue }
                        val k = r / hypot(x, y).coerceAtLeast(.0001f); x *= k; y *= k
                    } else {
                        minX = min(minX,x); maxX = max(maxX,x); minY = min(minY,y); maxY = max(maxY,y)
                    }
                    if (pen) path.lineTo(x,y) else path.moveTo(x,y)
                    pen = true
                }
                if (fill) path.close()
            }
            paint.style = if (fill) Paint.Style.FILL else Paint.Style.STROKE
            paint.color = if (fill) (if (dark) 0x21ffa871 else 0x1fff965b)
                          else (if (dark) 0xffd5a173 else 0xffbf8558).toInt()
            paint.strokeWidth = 1.15f
            c.drawPath(path, paint)
        }
        smallCountry = max(maxX-minX, maxY-minY) < 12
    }

    private fun drawLocator(c: Canvas, hw: Float, hh: Float) {
        var x = 0f; var y = 0f
        val point = marker
        if (point != null) {
            projection.project(point)
            if (projection.z <= 0) return
            x = projection.x; y = projection.y
            if (precise || smallCountry) {
                val radius = if (smallCountry) 6f else 3.6f
                if (precise) { color((if (dark) 0xffff9973 else 0xffff845d).toInt()); c.drawCircle(x,y,radius,paint) }
                color((if (precise) 0xfffff1dd else if (dark) 0xffd5a173 else 0xffbf8558).toInt())
                paint.style = Paint.Style.STROKE; paint.strokeWidth = 1.6f; c.drawCircle(x,y,radius,paint)
                if (smallCountry && precise) { color(0xfffff3df.toInt()); c.drawCircle(x,y,2f,paint) }
            }
        }
        if (moving()) return
        val name = label.ifEmpty { if (point != null) country else "" }
        if (name.isEmpty() || hw < 17 || hh < 15) return
        paint.typeface = Typeface.DEFAULT_BOLD; paint.textSize = 13f
        val w = min(2*hw - 8, paint.measureText(name) + 18)
        val gap = if (smallCountry) 21f else 10f
        val right = x <= 0
        val left = (if (right) x + gap else x - gap - w).coerceIn(3-hw, hw-w-3)
        val top = (if (point == null) projection.radius - 23 else y - if (smallCountry) 29 else 21).coerceIn(3-hh,hh-25)
        if (point != null && smallCountry) {
            color(if (dark) 0xfffff0d1.toInt() else 0xff3c505b.toInt())
            paint.strokeWidth = 1.1f
            c.drawLine(x + if (right) 6 else -6, y-3, if (right) left else left+w, top+11, paint)
        }
        color(0xff193e56.toInt()); c.drawRoundRect(left,top,left+w,top+22,11f,11f,paint)
        color(0xfffff6df.toInt()); paint.textAlign = Paint.Align.CENTER
        paint.textScaleX = min(1f,(w-8)/paint.measureText(name).coerceAtLeast(1f))
        c.drawText(name,left+w/2,top+11-(paint.ascent()+paint.descent())/2,paint)
        paint.textScaleX = 1f
    }
    private fun color(value: Int) {
        paint.color = value; paint.alpha = (255*fade).roundToInt(); paint.style = Paint.Style.FILL
    }
}
