package exact.app

import dev.exact.canvas.ExactElement
import dev.exact.canvas.ExactHatches

class Hatches : ExactHatches() {
    private var globe: RadioGlobe? = null

    override fun element(element: ExactElement) {
        if (element.hatch != "radio-globe") return
        if (element.isNew) {
            element.host { context ->
                RadioGlobe(context).also { globe = it; it.bind(element.words) }
            }
        } else {
            globe?.bind(element.words)
        }
    }

    override fun elementEnded(element: ExactElement) {
        if (element.hatch == "radio-globe") globe = null
    }
}
