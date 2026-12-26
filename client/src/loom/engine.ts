import {
    Color, DataTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute,
    Mesh, PerspectiveCamera, Plane, Raycaster, Scene, ShaderMaterial, SRGBColorSpace, Texture,
    TextureLoader, Vector2, Vector3, WebGLRenderer, LinearMipmapLinearFilter,
} from 'three'
import { fragmentShader, vertexShader } from './shaders'

const WIDTH = 3
const HEIGHT = 2
export const DYES = ['#ff2e74', '#1637d8', '#fff4e6', '#ff4b2b', '#0a8f68', '#7a0f45']

export interface LoomLayout {
    // Cloth centre and the loose threads' source, both as fractions of the canvas
    x: number
    y: number
    anchorX: number
    anchorY: number
    // Cloth width as a fraction of the canvas width
    width: number
    tilt: number
    lean: number
}

export class Loom {
    private renderer: WebGLRenderer
    private scene = new Scene()
    private camera = new PerspectiveCamera(32, 1, 0.1, 60)
    private material: ShaderMaterial
    private mesh: Mesh
    private frame = 0
    private last = 0
    private pointer = new Vector2()
    private pointerTarget = 0
    private pull = new Vector2()
    private raycaster = new Raycaster()
    private front = 0
    private swapping = false
    private canvas: HTMLCanvasElement
    private layout: LoomLayout
    private still: boolean
    private cleanups: (() => void)[] = []
    private slow = 0
    private ratio: number
    private segments: number
    // 0 nothing woven, 1 finished
    target = 1
    // Weaving speed, in cloths per second
    speed = 0.42

    constructor(canvas: HTMLCanvasElement, layout: LoomLayout, still = false) {
        this.canvas = canvas
        this.layout = layout
        this.still = still
        this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
        const small = canvas.clientWidth < 700
        const warps = small ? 96 : 132
        const wefts = small ? 64 : 88
        this.ratio = Math.min(window.devicePixelRatio, small ? 1.75 : 1.5)
        this.renderer.setPixelRatio(this.ratio)
        this.segments = small ? 180 : 240

        const blank = new DataTexture(new Uint8Array([255, 46, 116, 255]), 1, 1)
        blank.needsUpdate = true
        this.material = new ShaderMaterial({
            vertexShader,
            fragmentShader,
            side: DoubleSide,
            transparent: false,
            uniforms: {
                uTime: { value: 0 }, uFront: { value: 0 }, uSwap: { value: 0 }, uPulse: { value: 0 },
                uWarps: { value: warps }, uWefts: { value: wefts }, uAmp: { value: 0.0085 },
                uSize: { value: new Vector2(WIDTH, HEIGHT) },
                uAnchor: { value: new Vector3(-3, -1.4, 0.5) },
                uPointer: { value: new Vector3() },
                uLoose: { value: 1 },
                uMapA: { value: blank }, uMapB: { value: blank },
                uDyes: { value: DYES.map((dye) => new Color(dye)) },
            },
        })
        this.mesh = new Mesh(this.threads(warps, wefts, this.segments), this.material)
        this.mesh.frustumCulled = false
        this.scene.add(this.mesh)

        const observer = new ResizeObserver(() => this.resize())
        observer.observe(canvas)
        const visibility = new IntersectionObserver(([entry]) => (entry.isIntersecting ? this.play() : this.pause()))
        visibility.observe(canvas)
        const move = (event: PointerEvent) => this.onPointer(event)
        window.addEventListener('pointermove', move, { passive: true })
        this.cleanups.push(
            () => observer.disconnect(),
            () => visibility.disconnect(),
            () => window.removeEventListener('pointermove', move),
        )
        this.resize()
    }

    private threads(warps: number, wefts: number, segments: number) {
        const geometry = new InstancedBufferGeometry()
        const positions = new Float32Array((segments + 1) * 6)
        const index: number[] = []
        for (let i = 0; i <= segments; i++) {
            positions.set([-1, i / segments, 0, 1, i / segments, 0], i * 6)
            if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
        }
        geometry.setAttribute('position', new BufferAttribute(positions, 3))
        geometry.setIndex(index)
        const count = warps + wefts
        const indexes = new Float32Array(count)
        const kinds = new Float32Array(count)
        const seeds = new Float32Array(count)
        for (let i = 0; i < count; i++) {
            indexes[i] = i < warps ? i : i - warps
            kinds[i] = i < warps ? 0 : 1
            seeds[i] = (Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1
            if (seeds[i] < 0) seeds[i] += 1
        }
        geometry.setAttribute('aIndex', new InstancedBufferAttribute(indexes, 1))
        geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1))
        geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1))
        geometry.instanceCount = count
        return geometry
    }

    setLayout(layout: LoomLayout) {
        this.layout = layout
        this.resize()
    }

    private resize() {
        const width = this.canvas.clientWidth
        const height = this.canvas.clientHeight
        if (!width || !height) return
        this.renderer.setSize(width, height, false)
        this.camera.aspect = width / height
        // Distance at which the cloth takes the wanted share of the width
        const visible = WIDTH / this.layout.width
        const distance = visible / this.camera.aspect / 2 / Math.tan((this.camera.fov * Math.PI) / 360)
        this.camera.position.set(0, 0, distance)
        this.camera.updateProjectionMatrix()
        const visibleHeight = visible / this.camera.aspect
        const at = (x: number, y: number) => new Vector3((x - 0.5) * visible, (0.5 - y) * visibleHeight, 0)
        this.mesh.position.copy(at(this.layout.x, this.layout.y))
        this.mesh.rotation.set(this.layout.lean, this.layout.tilt, 0)
        this.mesh.updateMatrixWorld()
        this.material.uniforms.uAnchor.value.copy(this.mesh.worldToLocal(at(this.layout.anchorX, this.layout.anchorY)))
        if (this.still) this.render(0)
    }

    private onPointer(event: PointerEvent) {
        const box = this.canvas.getBoundingClientRect()
        const x = ((event.clientX - box.left) / box.width) * 2 - 1
        const y = 1 - ((event.clientY - box.top) / box.height) * 2
        this.pull.set(x, y)
        this.raycaster.setFromCamera(new Vector2(x, y), this.camera)
        const normal = new Vector3(0, 0, 1).applyQuaternion(this.mesh.quaternion)
        const hit = this.raycaster.ray.intersectPlane(new Plane().setFromNormalAndCoplanarPoint(normal, this.mesh.position), new Vector3())
        if (!hit) return
        const local = this.mesh.worldToLocal(hit)
        this.pointer.set(local.x, local.y)
        this.pointerTarget = Math.abs(local.x) < WIDTH / 2 + 0.2 && Math.abs(local.y) < HEIGHT / 2 + 0.2 ? 1 : 0
    }

    // A pluck that travels up the threads, for every bit of text that arrives
    pulse(strength = 1) {
        const uniform = this.material.uniforms.uPulse
        uniform.value = Math.min(1.6, uniform.value + strength * 0.5)
    }

    load(url: string) {
        return new Promise<Texture>((resolve, reject) => new TextureLoader().load(url, resolve, undefined, reject))
    }

    private prepare(texture: Texture) {
        texture.colorSpace = SRGBColorSpace
        texture.minFilter = LinearMipmapLinearFilter
        texture.anisotropy = 8
        texture.needsUpdate = true
        return texture
    }

    show(texture: Texture) {
        this.prepare(texture)
        this.material.uniforms.uMapA.value = texture
        this.material.uniforms.uMapB.value = texture
        if (this.still) this.render(0)
    }

    // Reweave the cloth into another design, row by row
    swap(texture: Texture) {
        if (this.still || this.front < 0.5) return this.show(texture)
        this.finishSwap()
        this.material.uniforms.uMapB.value = this.prepare(texture)
        this.material.uniforms.uSwap.value = 0.002
        this.swapping = true
    }

    private finishSwap() {
        const { uMapA, uMapB, uSwap } = this.material.uniforms
        uMapA.value = uMapB.value
        uSwap.value = 0
        this.swapping = false
    }

    private render(delta: number) {
        const { uTime, uFront, uSwap, uPulse, uPointer } = this.material.uniforms
        if (this.still) this.front = this.target
        else if (this.front < this.target) this.front = Math.min(this.target, this.front + delta * this.speed)
        else this.front = Math.max(this.target, this.front - delta * this.speed * 2)
        uTime.value += delta
        // The front runs a little past the foot so the last rows settle
        uFront.value = this.front * 1.12 - 0.04
        uPulse.value *= Math.exp(-delta * 2.4)
        uPointer.value.x += (this.pointer.x - uPointer.value.x) * Math.min(1, delta * 7)
        uPointer.value.y += (this.pointer.y - uPointer.value.y) * Math.min(1, delta * 7)
        uPointer.value.z += (this.pointerTarget - uPointer.value.z) * Math.min(1, delta * 3)
        if (this.swapping) {
            uSwap.value += delta * 0.5
            if (uSwap.value > 1.2) this.finishSwap()
        }
        if (!this.still) {
            this.mesh.rotation.y += (this.layout.tilt + this.pull.x * 0.07 - this.mesh.rotation.y) * Math.min(1, delta * 2)
            this.mesh.rotation.x += (this.layout.lean - this.pull.y * 0.05 - this.mesh.rotation.x) * Math.min(1, delta * 2)
        }
        this.renderer.render(this.scene, this.camera)
    }

    private play() {
        if (this.still) return this.render(0)
        if (this.frame) return
        this.last = performance.now()
        const loop = (now: number) => {
            this.frame = requestAnimationFrame(loop)
            this.adapt(now - this.last)
            this.render(Math.min(0.05, (now - this.last) / 1000))
            this.last = now
        }
        this.frame = requestAnimationFrame(loop)
    }

    // Slow machines get fewer pixels, then simpler threads, until the motion is smooth
    private adapt(elapsed: number) {
        this.slow = elapsed > 42 && elapsed < 250 ? this.slow + 1 : Math.max(0, this.slow - 1)
        if (this.slow < 25) return
        this.slow = 0
        if (this.ratio > 1) {
            this.ratio = Math.max(1, this.ratio * 0.75)
            this.renderer.setPixelRatio(this.ratio)
            this.resize()
        } else if (this.segments > 150) {
            this.segments = 150
            const { uWarps, uWefts } = this.material.uniforms
            this.mesh.geometry.dispose()
            this.mesh.geometry = this.threads(uWarps.value, uWefts.value, this.segments)
        }
    }

    private pause() {
        cancelAnimationFrame(this.frame)
        this.frame = 0
    }

    dispose() {
        this.pause()
        this.cleanups.forEach((cleanup) => cleanup())
        this.mesh.geometry.dispose()
        this.material.dispose()
        this.renderer.dispose()
    }
}
