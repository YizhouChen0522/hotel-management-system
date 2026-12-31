import { Canvas, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Component, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Box3, Vector3, LoadingManager } from 'three'
import type { Object3D, Mesh, MeshStandardMaterial, Material, Texture } from 'three'
import type { SpatialCamera, SpatialFloor, SpatialManifest } from './spatial-types'
import { readSpatialAsset } from './spatial-api'

type ResolvedCamera = {
  position: [number, number, number]
  target: [number, number, number]
  minDistance: number
  maxDistance: number
}

const DEFAULT_CAMERA: ResolvedCamera = {
  position: [12, 8, 13],
  target: [0, 2.3, 0],
  minDistance: 8,
  maxDistance: 30,
}

function resolveCamera(camera?: SpatialCamera | null): ResolvedCamera {
  return {
    position: camera?.position ?? DEFAULT_CAMERA.position,
    target: camera?.target ?? DEFAULT_CAMERA.target,
    minDistance: camera?.minDistance ?? DEFAULT_CAMERA.minDistance,
    maxDistance: camera?.maxDistance ?? DEFAULT_CAMERA.maxDistance,
  }
}

class ViewerBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onError() }
  render() { return this.state.failed ? null : this.props.children }
}

function ContextLossHandler({ onError }: { onError: () => void }) {
  const { gl } = useThree()
  useEffect(() => {
    const lost = (event: Event) => { event.preventDefault(); onError() }
    gl.domElement.addEventListener('webglcontextlost', lost)
    return () => gl.domElement.removeEventListener('webglcontextlost', lost)
  }, [gl, onError])
  return null
}

function resolveFloorKey(object: Object3D, floorNames: Map<string, string>): string | null {
  let current: Object3D | null = object
  while (current) {
    const key = floorNames.get(current.name)
    if (key) return key
    current = current.parent
  }
  return null
}

function ownModelResources(models: Object3D[]) {
  const textures = new Set<Texture>()
  const materials = new Set<Material>()
  const geometries = new Set<Mesh['geometry']>()
  models.forEach((model) => model.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh) return
    geometries.add(mesh.geometry)
    const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    meshMaterials.forEach((material: Material) => {
      Object.values(material).forEach((value: unknown) => { if (value && typeof value === 'object' && 'isTexture' in value) textures.add(value as Texture) })
      materials.add(material)
    })
  }))
  return () => {
    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    textures.forEach((texture) => { texture.dispose(); if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close() })
  }
}

function CameraControls({ reset, config }: { reset: number; config: ResolvedCamera }) {
  const { camera, invalidate } = useThree()
  const [px, py, pz] = config.position
  const [tx, ty, tz] = config.target
  useEffect(() => {
    camera.position.set(px, py, pz)
    camera.lookAt(tx, ty, tz)
    invalidate()
  }, [camera, invalidate, reset, px, py, pz, tx, ty, tz])
  return <OrbitControls key={reset} makeDefault target={[tx, ty, tz]} minDistance={config.minDistance} maxDistance={config.maxDistance} />
}

function Building({ model, floors, onSelect, onHover }: { model: Object3D; floors: SpatialFloor[]; onSelect: (floorKey: string) => void; onHover: (floorKey: string | null) => void }) {
  const { invalidate } = useThree()
  const floorNames = useMemo(() => new Map(floors.map((floor) => [floor.modelNode, floor.floorKey])), [floors])
  const [hovered, setHovered] = useState<string | null>(null)

  useEffect(() => {
    if (!hovered) return
    const owned: { mesh: Mesh; original: Material | Material[]; cloned: Material | Material[] }[] = []
    const highlightOne = (mat: Material) => {
      const copy = mat.clone()
      if ('emissive' in copy) {
        const std = copy as MeshStandardMaterial
        std.emissive.set('#8d6840')
        std.emissiveIntensity = 0.65
      }
      return copy
    }
    model.traverse((object) => {
      const mesh = object as Mesh
      if (!mesh.isMesh) return
      if (resolveFloorKey(mesh, floorNames) !== hovered) return
      const original = mesh.material
      const cloned = Array.isArray(original) ? original.map(highlightOne) : highlightOne(original)
      mesh.material = cloned
      owned.push({ mesh, original, cloned })
    })
    invalidate()
    return () => {
      owned.forEach(({ mesh, original, cloned }) => {
        mesh.material = original
        if (Array.isArray(cloned)) cloned.forEach((material) => material.dispose())
        else cloned.dispose()
      })
      invalidate()
    }
  }, [model, floorNames, hovered, invalidate])

  function pointerMove(event: ThreeEvent<PointerEvent>) {
    const key = resolveFloorKey(event.object, floorNames)
    if (key) event.stopPropagation()
    setHovered(key)
    onHover(key)
  }
  return <primitive object={model} onPointerMove={pointerMove} onPointerOut={() => { setHovered(null); onHover(null) }}
    onClick={(event: ThreeEvent<MouseEvent>) => {
      if (event.delta < 6) {
        const key = resolveFloorKey(event.object, floorNames)
        if (key) {
          event.stopPropagation()
          onSelect(key)
        }
      }
    }} />
}

export function BuildingViewer({ manifest, floors, onSelect, onHover, onError, resetLabel }: {
  manifest: SpatialManifest
  floors: SpatialFloor[]
  onSelect: (floorKey: string) => void
  onHover: (floorKey: string | null) => void
  onError: () => void
  resetLabel: string
}) {
  const [reset, setReset] = useState(0)
  const [model, setModel] = useState<Object3D | null>(null)
  const cameraConfig = useMemo(() => resolveCamera(manifest.camera), [manifest.camera])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    let release: (() => void) | null = null
    const manager = new LoadingManager()
    manager.setURLModifier((url) => { if (!url.startsWith('blob:')) throw Error('External model resource rejected'); return url })
    readSpatialAsset(manifest, manifest.model, controller.signal)
      .then((bytes) => new GLTFLoader(manager).parseAsync(bytes, ''))
      .then((gltf) => {
        if (!active) { ownModelResources(gltf.scenes)(); return }
        const loaded = gltf.scene
        release = ownModelResources(gltf.scenes)
        const bounds = new Box3().setFromObject(loaded)
        const center = bounds.getCenter(new Vector3())
        const extent = Math.max(...bounds.getSize(new Vector3()).toArray())
        if (!Number.isFinite(extent) || extent <= 0) { release(); release = null; throw Error('Invalid model bounds') }
        const scale = 9 / extent
        loaded.position.sub(center)
        loaded.scale.setScalar(scale)
        loaded.position.multiplyScalar(scale)
        loaded.position.y += cameraConfig.target[1]
        setModel(loaded)
      })
      .catch(() => { if (active) onError() })
    return () => {
      active = false
      controller.abort()
      setModel(null)
      release?.()
    }
  }, [manifest, onError, cameraConfig])

  return <div className="spatial-building">
    <button type="button" className="spatial-reset" aria-label={resetLabel} title={resetLabel} onClick={() => setReset((value) => value + 1)}>↺</button>
    <ViewerBoundary onError={onError}><Canvas frameloop="demand" camera={{ position: cameraConfig.position, fov: 43 }} gl={{ antialias: true }}>
      <ContextLossHandler onError={onError} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[8, 12, 10]} intensity={2} />
      {model && <Building model={model} floors={floors} onSelect={onSelect} onHover={onHover} />}
      <CameraControls reset={reset} config={cameraConfig} />
    </Canvas></ViewerBoundary>
  </div>
}
