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
    private val sphereClip = Path()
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
    private var animTime = 0.0
    private var fade = 1f
    private var posted = false
    private var previousRate: Float? = null

    // Cached shaders rebuilt only on size or theme change.
    private var cachedR = -1f
    private var castShadow: Shader? = null
    private var outerHalo: Shader? = null
    private var sunSheen: Shader? = null
    private var shade: Shader? = null
    private var fresnel: Shader? = null
    private var bounce: Shader? = null
    private var cloudShader: Shader? = null

    private var landing: Landing? = null
    private data class Landing(val start: Double, val duration: Double, val lon: Double, val lat: Double,
                               val dx: Double, val dy: Double, val vx: Double, val vy: Double)
    private data class CloudWisp(val lon: Double, val lat: Double, val rx: Float, val ry: Float, val tiltDeg: Float, val alpha: Float)

    private val clouds = arrayOf(
        CloudWisp(-142.0, 34.0, 0.24f, 0.085f, -12.6f, 0.20f),
        CloudWisp(-126.0, 29.0, 0.16f, 0.065f, -8.6f, 0.16f),
        CloudWisp(-92.0, 14.0, 0.22f, 0.075f, 6.9f, 0.18f),
        CloudWisp(-58.0, -18.0, 0.25f, 0.085f, 13.8f, 0.19f),
        CloudWisp(-36.0, 44.0, 0.26f, 0.090f, -16.0f, 0.21f),
        CloudWisp(-18.0, 39.0, 0.17f, 0.068f, -10.3f, 0.15f),
        CloudWisp(8.0, -32.0, 0.24f, 0.082f, 11.5f, 0.18f),
        CloudWisp(28.0, 51.0, 0.21f, 0.078f, -11.5f, 0.17f),
        CloudWisp(54.0, 18.0, 0.20f, 0.072f, 5.7f, 0.16f),
        CloudWisp(86.0, -24.0, 0.26f, 0.088f, 14.9f, 0.20f),
        CloudWisp(114.0, 36.0, 0.23f, 0.082f, -12.6f, 0.19f),
        CloudWisp(136.0, 8.0, 0.22f, 0.076f, 8.0f, 0.18f),
        CloudWisp(162.0, -38.0, 0.25f, 0.086f, 10.3f, 0.19f),
        CloudWisp(-168.0, -12.0, 0.21f, 0.074f, 6.9f, 0.17f),
        CloudWisp(-74.0, 48.0, 0.19f, 0.072f, -14.3f, 0.16f),
        CloudWisp(42.0, -8.0, 0.19f, 0.068f, 9.2f, 0.15f),
    )

    private fun now() = System.nanoTime() * 1e-9
    private fun wrap(angle: Double) = ((angle + 180) % 360 + 360) % 360 - 180
    private fun invalidateShaders() {
        cachedR = -1f
        castShadow = null; outerHalo = null; sunSheen = null
        shade = null; fresnel = null; bounce = null; cloudShader = null
    }

    private fun ensureShaders(r: Float) {
        if (cachedR == r && shade != null) return
        cachedR = r
        sphereClip.rewind()
        sphereClip.addCircle(0f, 0f, r, Path.Direction.CW)
        castShadow = RadialGradient(0f, 0f, r * 0.78f,
            intArrayOf(if (dark) 0x75020a14 else 0x2e124062, if (dark) 0x29020a14 else 0x0f124062, 0x00000000),
            floatArrayOf(0.06f, 0.52f, 1f), Shader.TileMode.CLAMP)
        outerHalo = RadialGradient(-0.05f * r, -0.05f * r, r * 1.11f,
            intArrayOf(if (dark) 0x5c48aee6 else 0x6174ccf6, if (dark) 0x24368cce else 0x2694dcfa, 0x0094dcfa),
            floatArrayOf(0.79f, 0.90f, 1f), Shader.TileMode.CLAMP)
        sunSheen = RadialGradient(-0.36f * r, -0.38f * r, r * 0.68f,
            intArrayOf(if (dark) 0x2986d2f4 else 0x3dcaf2ff, if (dark) 0x0d62b2de else 0x179ee0fa, 0x009ee0fa),
            floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
        shade = RadialGradient(-0.40f * r, -0.42f * r, r * 1.54f,
            intArrayOf(
                if (dark) 0x2e94d4f4 else 0x33fffcf0,
                0x00245372,
                if (dark) 0x5706182c else 0x3d0c3054,
                if (dark) 0x9e030e1c.toInt() else 0x85071e3a.toInt()
            ),
            floatArrayOf(0f, 0.42f, 0.78f, 1f), Shader.TileMode.CLAMP)
        fresnel = RadialGradient(0f, 0f, r,
            intArrayOf(
                0x008cdafc,
                if (dark) 0x1f54aee4 else 0x2484d4f8,
                if (dark) 0x5274ccf8 else 0x61b6eaff,
                if (dark) 0x759ce2ff else 0x8fe2f8ff.toInt()
            ),
            floatArrayOf(0.72f, 0.88f, 0.96f, 1f), Shader.TileMode.CLAMP)
        bounce = RadialGradient(0.62f * r, 0.62f * r, r * 0.72f,
            intArrayOf(if (dark) 0x29488aba else 0x389ed8f4, 0x009ed8f4),
            floatArrayOf(0f, 1f), Shader.TileMode.CLAMP)
        cloudShader = RadialGradient(0f, 0f, 1f,
            intArrayOf(if (dark) 0xffd2eafc.toInt() else 0xffffffff.toInt(),
                if (dark) 0x6bd2eafc else 0x6bffffff,
                if (dark) 0x00d2eafc else 0x00ffffff),
            floatArrayOf(0.06f, 0.55f, 1f), Shader.TileMode.CLAMP)
    }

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
        if (dark != night) { dark = night; invalidateShaders() }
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
        animTime += dt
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
    private fun animating() = !still && (moving() || station.isNotEmpty())
    private fun schedule() {
        val visible = isAttachedToWindow && windowVisibility == VISIBLE
        // Only request 120Hz when actively spinning/landing; ambient clouds & pulse run at normal refresh rate.
        requestRate(visible && moving())
        val active = visible && animating()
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
    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) { invalidateShaders() }

    override fun onDraw(c: Canvas) {
        val halfWidth = width / (2 * density)
        val halfHeight = height / (2 * density)
        val half = min(halfWidth, halfHeight)
        val r = half - max(14f, half * 0.11f)
        if (r <= 0) return
        ensureShaders(r)
        c.save()
        c.scale(density, density)
        c.translate(halfWidth, halfHeight)

        // 1. Subtle floating cast shadow beneath the globe (fits cleanly inside view bounds).
        c.save()
        c.translate(r * 0.04f, r * 0.94f)
        c.scale(1f, 0.14f)
        paint.style = Paint.Style.FILL; paint.color = Color.WHITE; paint.alpha = 255; paint.shader = castShadow
        c.drawCircle(0f, 0f, r * 0.78f, paint)
        c.restore()

        // 2. Outer atmospheric halo blending the globe into the sky.
        paint.shader = outerHalo
        c.drawCircle(0f, 0f, r * 1.11f, paint)
        paint.shader = null

        // Clip interior layers to a razor-clean sphere silhouette.
        c.save()
        c.clipPath(sphereClip)
        projection.orient(lon, lat, r)
        mesh.draw(c, mapPaint, projection)

        // Soft sunlit sheen across the upper-left hemisphere.
        paint.style = Paint.Style.FILL; paint.color = Color.WHITE; paint.alpha = 255; paint.shader = sunSheen
        c.drawCircle(0f, 0f, r, paint)
        paint.shader = null

        drawCountry(c, r)
        drawClouds(c, r)

        // Sculptural 3D spherical lighting: Fresnel inner limb, core shadow, and sky bounce.
        paint.style = Paint.Style.FILL; paint.color = Color.WHITE; paint.alpha = 255
        paint.shader = fresnel; c.drawCircle(0f, 0f, r, paint)
        paint.shader = shade; c.drawCircle(0f, 0f, r, paint)
        paint.shader = bounce; c.drawCircle(0f, 0f, r, paint)
        paint.shader = null
        c.restore()

        if (!search && station.isNotEmpty() && fade > 0) drawLocator(c, halfWidth, halfHeight)
        c.restore()
    }

    private fun drawClouds(c: Canvas, r: Float) {
        val drift = if (still) 0.0 else animTime * 1.15
        val cloudScale = if (dark) 0.72f else 1.0f
        val alt = 1.008f
        paint.style = Paint.Style.FILL
        paint.color = Color.WHITE
        paint.shader = cloudShader
        for (wisp in clouds) {
            projection.project(Location(wisp.lat, wisp.lon + drift))
            if (projection.z <= 0.06f) continue
            val sx = projection.x * alt
            val sy = projection.y * alt
            val limbFade = ((projection.z - 0.06f) / 0.42f).coerceIn(0f, 1f)
            val alpha = (wisp.alpha * cloudScale * limbFade * 255f).roundToInt().coerceIn(0, 255)
            if (alpha <= 1) continue
            val radDeg = Math.toDegrees(atan2(projection.y.toDouble(), projection.x.toDouble())).toFloat()
            val rx = wisp.rx * r
            val ry = wisp.ry * r
            paint.alpha = alpha
            c.save()
            c.translate(sx, sy)
            c.rotate(radDeg)
            c.scale(max(0.28f, projection.z), 1f)
            c.rotate(wisp.tiltDeg - radDeg)
            c.scale(rx, ry)
            c.drawCircle(0f, 0f, 1f, paint)
            c.restore()
        }
        paint.shader = null
        paint.alpha = 255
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
            if (fill) {
                paint.style = Paint.Style.FILL
                paint.color = if (dark) 0x36ffa46a else 0x30ff8c4c
                c.drawPath(path, paint)
            } else {
                paint.style = Paint.Style.STROKE
                paint.color = if (dark) 0x57ffa46a else 0x52ff8846
                paint.strokeWidth = 2.6f
                c.drawPath(path, paint)
                paint.color = (if (dark) 0xfff2a46e else 0xffe3773f).toInt()
                paint.strokeWidth = 1.15f
                c.drawPath(path, paint)
            }
        }
        smallCountry = max(maxX-minX, maxY-minY) < 12
    }

    private fun drawLocator(c: Canvas, hw: Float, hh: Float) {
        var x = 0f; var y = 0f
        val point = marker
        val pulseBase = if (dark) 0x00ff9973 else 0x00ff845d
        if (point != null) {
            projection.project(point)
            if (projection.z <= 0) return
            x = projection.x; y = projection.y
            if (precise || smallCountry) {
                // Radio signal pulse ripples.
                paint.style = Paint.Style.STROKE
                if (!still) {
                    val cycle = 2.4
                    for (k in 0..1) {
                        val phase = ((animTime / cycle) + k * 0.5) % 1.0
                        val eased = (1.0 - (1.0 - phase) * (1.0 - phase)).toFloat()
                        val pulseR = (if (smallCountry) 6f else 4f) + eased * 18f
                        val pulseAlpha = ((1.0 - phase) * (1.0 - phase) * 0.72 * fade * 255).roundToInt().coerceIn(0, 255)
                        paint.color = pulseBase or (pulseAlpha shl 24)
                        paint.strokeWidth = 1.7f - eased * 1.0f
                        c.drawCircle(x, y, pulseR, paint)
                    }
                } else {
                    val a = (0.26f * fade * 255).roundToInt().coerceIn(0, 255)
                    paint.color = pulseBase or (a shl 24)
                    paint.strokeWidth = 1.3f
                    c.drawCircle(x, y, if (smallCountry) 11f else 9f, paint)
                }

                // Soft coral beacon aura.
                val glowR = if (smallCountry) 13f else 10f
                val glowA = (0.42f * fade * 255).roundToInt().coerceIn(0, 255)
                paint.style = Paint.Style.FILL
                paint.color = Color.WHITE; paint.alpha = 255
                paint.shader = RadialGradient(x, y, glowR,
                    intArrayOf(pulseBase or (glowA shl 24), pulseBase), floatArrayOf(0.1f, 1f), Shader.TileMode.CLAMP)
                c.drawCircle(x, y, glowR, paint)
                paint.shader = null

                // Core jewel pin.
                val radius = if (smallCountry) 6f else 3.6f
                if (precise) { color((if (dark) 0xffff9973 else 0xffff845d).toInt()); c.drawCircle(x, y, radius, paint) }
                color((if (precise) (if (dark) 0xfffff4e6 else 0xfffff7ed) else if (dark) 0xfff2a46e else 0xffe3773f).toInt())
                paint.style = Paint.Style.STROKE; paint.strokeWidth = 1.65f; c.drawCircle(x, y, radius, paint)
                if (smallCountry && precise) { color(0xfffff6eb.toInt()); c.drawCircle(x, y, 2f, paint) }
            }
        }
        if (moving()) return
        val name = label.ifEmpty { if (point != null) country else "" }
        if (name.isEmpty() || hw < 17 || hh < 15) return
        paint.typeface = Typeface.DEFAULT_BOLD; paint.textSize = 12.5f
        val w = min(2 * hw - 8, paint.measureText(name) + 20)
        val gap = if (smallCountry) 21f else 11f
        val right = x <= 0
        val left = (if (right) x + gap else x - gap - w).coerceIn(3 - hw, hw - w - 3)
        val top = (if (point == null) projection.radius - 24 else y - if (smallCountry) 29 else 21).coerceIn(3 - hh, hh - 26)
        if (point != null && smallCountry) {
            color(if (dark) 0xd1f4ead6.toInt() else 0xc718364a.toInt())
            paint.style = Paint.Style.STROKE; paint.strokeWidth = 1.1f
            c.drawLine(x + if (right) 6 else -6, y - 3, if (right) left else left + w, top + 11.5f, paint)
        }
        // Subtle pill drop shadow.
        paint.style = Paint.Style.FILL
        paint.color = (if (dark) 0x6b020a14 else 0x420a2236)
        paint.alpha = (paint.alpha * fade).roundToInt()
        c.drawRoundRect(left, top + 2.5f, left + w, top + 25.5f, 11.5f, 11.5f, paint)

        // Translucent glass-tinted pill fill + luminous border.
        paint.color = (if (dark) 0xe00c2030 else 0xd6123044).toInt()
        paint.alpha = (paint.alpha * fade).roundToInt()
        c.drawRoundRect(left, top, left + w, top + 23, 11.5f, 11.5f, paint)
        paint.style = Paint.Style.STROKE; paint.strokeWidth = 0.85f
        paint.color = (if (dark) 0x47b0dcf6 else 0x52dcf2ff)
        paint.alpha = (paint.alpha * fade).roundToInt()
        c.drawRoundRect(left, top, left + w, top + 23, 11.5f, 11.5f, paint)

        color(if (dark) 0xfff4faff.toInt() else 0xfff7fbff.toInt())
        paint.textAlign = Paint.Align.CENTER
        paint.textScaleX = min(1f, (w - 10) / paint.measureText(name).coerceAtLeast(1f))
        c.drawText(name, left + w / 2, top + 11.5f - (paint.ascent() + paint.descent()) / 2, paint)
        paint.textScaleX = 1f
    }

    private fun color(value: Int) {
        paint.color = value; paint.alpha = (255 * fade).roundToInt(); paint.style = Paint.Style.FILL
    }
}
