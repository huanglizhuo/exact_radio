package exact.app

import android.content.Context
import android.graphics.*
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

internal data class Location(val lat: Double, val lon: Double)

internal class GlobeAtlas(private val context: Context) {
    private fun load(name: String) = context.assets.open("app/assets/$name.json").bufferedReader().use {
        JSONObject(it.readText())
    }
    private val atlas = load("country-atlas")
    private val terrain = load("globe-terrain").getJSONArray("layers")
    private val locations = load("globe-locations")
    fun location(table: String, country: String): Location? =
        locations.getJSONObject(table).optJSONArray(country)?.let { Location(it.getDouble(0), it.getDouble(1)) }

    private val arcs = atlas.getJSONArray("arcs")
    private val shapes = atlas.getJSONObject("countries")
    private val textures = mutableMapOf<Boolean, BitmapShader>()

    /** Paint the flat atlas once per appearance. Rotation only changes mesh vertices. */
    fun texture(dark: Boolean): BitmapShader = textures.getOrPut(dark) {
        val bitmap = Bitmap.createBitmap(MAP_WIDTH, MAP_HEIGHT, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(if (dark) 0xff144464.toInt() else 0xff1c6da2.toInt())

        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        // Restrained graticule: stop meridians at ±75° to avoid polar pinching.
        paint.style = Paint.Style.STROKE
        paint.color = if (dark) 0x14a0d6f2 else 0x17cceefc
        paint.strokeWidth = 1.2f
        val topMeridian = MAP_HEIGHT * 15f / 180f
        val bottomMeridian = MAP_HEIGHT * 165f / 180f
        for (x in 0..8) {
            val mx = x * MAP_WIDTH / 8f
            canvas.drawLine(mx, topMeridian, mx, bottomMeridian, paint)
        }
        for (lat in listOf(-60f, -30f, 0f, 30f, 60f)) {
            val my = (90f - lat) * MAP_HEIGHT / 180f
            canvas.drawLine(0f, my, MAP_WIDTH.toFloat(), my, paint)
        }

        val landPath = Path()
        val land = atlas.getJSONArray("land")
        for (i in 0 until land.length()) append(landPath, land.getJSONArray(i), true)

        // Soft turquoise coastal shelf glow around landmasses before filling land.
        paint.style = Paint.Style.STROKE
        paint.strokeJoin = Paint.Join.ROUND
        paint.color = if (dark) 0x2240a6c6 else 0x2654cee8
        paint.strokeWidth = 22f
        canvas.drawPath(landPath, paint)
        paint.color = if (dark) 0x2e62c0d8 else 0x3886e4f4
        paint.strokeWidth = 9f
        canvas.drawPath(landPath, paint)

        // Harmonized base land fill.
        paint.style = Paint.Style.FILL
        paint.color = if (dark) 0xff5c785c.toInt() else 0xff8eb173.toInt()
        canvas.drawPath(landPath, paint)

        // Softened natural biome layers with subtle blur for smooth Apple-Maps-like transitions.
        canvas.save()
        canvas.clipPath(landPath)
        val terrainPath = Path()
        val terrainAlpha = if (dark) 143 else 163
        paint.maskFilter = BlurMaskFilter(4f, BlurMaskFilter.Blur.NORMAL)
        for (i in 0 until terrain.length()) {
            val layer = terrain.getJSONObject(i)
            val rings = layer.getJSONArray("rings")
            terrainPath.rewind()
            for (j in 0 until rings.length()) append(terrainPath, rings.getJSONArray(j), true)
            paint.color = Color.parseColor(layer.getString(if (dark) "dark" else "light"))
            paint.alpha = terrainAlpha
            canvas.drawPath(terrainPath, paint)
        }
        paint.maskFilter = null
        paint.alpha = 255
        canvas.restore()

        // Delicate coastline rim highlight.
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = 1.4f
        paint.color = if (dark) 0x2996ced6 else 0x3de8f8ee
        canvas.drawPath(landPath, paint)

        // Subtle country borders.
        val borderPath = Path()
        val borders = atlas.getJSONArray("borders")
        for (i in 0 until borders.length()) append(borderPath, arcs.getJSONArray(borders.getInt(i)), false)
        paint.strokeWidth = 1.25f
        paint.color = if (dark) 0x571c302e else 0x422a4236
        canvas.drawPath(borderPath, paint)

        BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    }

    private fun append(path: Path, ring: JSONArray, closed: Boolean) {
        for (i in 0 until ring.length() step 2) {
            val x = (ring.getInt(i) / 100f + 180f) * MAP_WIDTH / 360f
            val y = (90f - ring.getInt(i + 1) / 100f) * MAP_HEIGHT / 180f
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        if (closed) path.close()
    }

    fun country(code: String): Country? {
        val shape = shapes.optJSONObject(code) ?: return null
        val fill = shape.getJSONArray("fill")
        val outline = shape.getJSONArray("outline")
        return Country(Array(fill.length()) { vectorRing(fill.getJSONArray(it)) },
            Array(outline.length()) { vectorRing(arcs.getJSONArray(outline.getInt(it))) })
    }

    private fun vectorRing(ring: JSONArray): FloatArray {
        val result = FloatArray(ring.length() / 2 * 3)
        for (i in 0 until ring.length() step 2) {
            val lon = Math.toRadians(ring.getDouble(i) / 100)
            val lat = Math.toRadians(ring.getDouble(i+1) / 100)
            val k = i / 2 * 3
            result[k] = (cos(lat) * cos(lon)).toFloat()
            result[k+1] = (cos(lat) * sin(lon)).toFloat()
            result[k+2] = sin(lat).toFloat()
        }
        return result
    }

    data class Country(val fills: Array<FloatArray>, val outlines: Array<FloatArray>)

    companion object {
        const val MAP_WIDTH = 2048
        const val MAP_HEIGHT = 1024
    }
}

/** A fixed geographic grid; the wrap seam has separate vertices at each texture edge. */
internal class GlobeMesh {
    private val columns = 108
    private val rows = 54
    private val stride = columns + 1
    private val count = stride * (rows + 1)
    private val world = FloatArray(count * 3)
    private val uv = FloatArray(count * 2)
    private val xy = FloatArray(count * 2)
    private val depth = FloatArray(count)
    private val indices = ShortArray(columns * rows * 6)
    init {
        for (row in 0..rows) for (col in 0..columns) {
            val i = row * stride + col
            val lon = (2.0 * col / columns - 1) * PI
            val lat = (0.5 - row.toDouble() / rows) * PI
            world[3*i] = (cos(lat) * cos(lon)).toFloat()
            world[3*i+1] = (cos(lat) * sin(lon)).toFloat()
            world[3*i+2] = sin(lat).toFloat()
            uv[2*i] = col.toFloat() / columns * GlobeAtlas.MAP_WIDTH
            uv[2*i+1] = row.toFloat() / rows * GlobeAtlas.MAP_HEIGHT
        }
    }

    fun draw(c: Canvas, paint: Paint, p: Projection) {
        for (i in 0 until count) {
            p.project(world[3*i], world[3*i+1], world[3*i+2])
            xy[i*2] = p.x
            xy[i*2+1] = p.y
            depth[i] = p.z
        }
        var n = 0
        for (row in 0 until rows) for (col in 0 until columns) {
            val a = row * stride + col
            val b = a + 1
            val d = a + stride
            val e = d + 1
            if (depth[a] + depth[b] + depth[e] > 0) {
                indices[n++] = a.toShort(); indices[n++] = b.toShort(); indices[n++] = e.toShort()
            }
            if (depth[a] + depth[e] + depth[d] > 0) {
                indices[n++] = a.toShort(); indices[n++] = e.toShort(); indices[n++] = d.toShort()
            }
        }
        c.drawVertices(Canvas.VertexMode.TRIANGLES, xy.size, xy, 0, uv, 0, null, 0, indices, 0, n, paint)
    }
}

internal class Projection {
    private var cl = 1f; private var sl = 0f
    private var cp = 1f; private var sp = 0f
    var radius = 1f
    var x = 0f; var y = 0f; var z = 0f
    fun orient(lon: Double, lat: Double, r: Float) {
        val l = Math.toRadians(lon); val p = Math.toRadians(lat)
        cl = cos(l).toFloat(); sl = sin(l).toFloat(); cp = cos(p).toFloat(); sp = sin(p).toFloat()
        radius = r
    }
    fun project(a: Float, b: Float, c: Float) {
        val forward = a * cl + b * sl
        x = (b * cl - a * sl) * radius
        y = (forward * sp - c * cp) * radius
        z = forward * cp + c * sp
    }
    fun project(point: Location) {
        val lat = Math.toRadians(point.lat); val lon = Math.toRadians(point.lon)
        project((cos(lat) * cos(lon)).toFloat(), (cos(lat) * sin(lon)).toFloat(), sin(lat).toFloat())
    }
}
