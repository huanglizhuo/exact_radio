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
        canvas.drawColor(if (dark) 0xff194661.toInt() else 0xff195b85.toInt())
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        paint.color = 0x1aaed8ea
        paint.strokeWidth = 1.2f
        for (x in 0..8) canvas.drawLine(x * MAP_WIDTH / 8f, 0f, x * MAP_WIDTH / 8f, MAP_HEIGHT.toFloat(), paint)
        for (y in 1..3) canvas.drawLine(0f, y * MAP_HEIGHT / 4f, MAP_WIDTH.toFloat(), y * MAP_HEIGHT / 4f, paint)
        val path = Path()
        val land = atlas.getJSONArray("land")
        for (i in 0 until land.length()) append(path, land.getJSONArray(i), true)
        paint.color = if (dark) 0xff819367.toInt() else 0xff87a06a.toInt()
        canvas.drawPath(path, paint)
        canvas.save()
        canvas.clipPath(path)
        for (i in 0 until terrain.length()) {
            val layer = terrain.getJSONObject(i)
            val rings = layer.getJSONArray("rings")
            path.rewind()
            for (j in 0 until rings.length()) append(path, rings.getJSONArray(j), true)
            paint.color = Color.parseColor(layer.getString(if (dark) "dark" else "light"))
            canvas.drawPath(path, paint)
        }
        canvas.restore()
        path.rewind()
        val borders = atlas.getJSONArray("borders")
        for (i in 0 until borders.length()) append(path, arcs.getJSONArray(borders.getInt(i)), false)
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = 1.6f
        paint.color = if (dark) 0x7835433e else 0x6b3a483a
        canvas.drawPath(path, paint)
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
        const val MAP_WIDTH = 1536
        const val MAP_HEIGHT = 768
    }
}

/** A fixed geographic grid; the wrap seam has separate vertices at each texture edge. */
internal class GlobeMesh {
    private val columns = 90
    private val rows = 45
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
