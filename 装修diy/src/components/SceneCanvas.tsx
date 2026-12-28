import { useEffect, useMemo, useRef } from 'react'
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Html, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { RoomScene, SceneMaterial, SceneObject } from '../types/scene'

declare global {
  interface Window {
    __museCaptureFinalView?: () => string | null
  }
}

interface ObjectProps {
  item: SceneObject
  material: SceneMaterial
  selected: boolean
  onSelect: (id: string) => void
}

export type ViewMode = 'overview' | 'first-person'

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function createSurfaceTexture(material: SceneMaterial) {
  if (typeof document === 'undefined') return null
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return null
  const seed = [...material.color].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7)
  const random = seededRandom(seed)
  context.fillStyle = material.color
  context.fillRect(0, 0, size, size)

  if (material.finish === 'wood') {
    context.globalAlpha = 0.18
    for (let plank = 0; plank < 8; plank += 1) {
      const x = plank * 32
      context.fillStyle = plank % 2 ? '#24190f' : '#fff2d9'
      context.fillRect(x, 0, 1.5, size)
      for (let grain = 0; grain < 13; grain += 1) {
        context.strokeStyle = grain % 3 ? '#3d2818' : '#fff0d2'
        context.lineWidth = 0.5 + random()
        context.beginPath()
        const gx = x + 5 + random() * 23
        context.moveTo(gx, 0)
        context.bezierCurveTo(gx + random() * 5 - 2.5, 80, gx + random() * 5 - 2.5, 170, gx + random() * 3 - 1.5, size)
        context.stroke()
      }
    }
  } else if (material.finish === 'stone') {
    context.globalAlpha = 0.16
    for (let dot = 0; dot < 520; dot += 1) {
      context.fillStyle = random() > 0.5 ? '#ffffff' : '#39332f'
      const radius = random() * 1.7
      context.beginPath()
      context.arc(random() * size, random() * size, radius, 0, Math.PI * 2)
      context.fill()
    }
    context.globalAlpha = 0.24
    for (let vein = 0; vein < 7; vein += 1) {
      context.strokeStyle = vein % 2 ? '#f5efe5' : '#5c554f'
      context.lineWidth = 0.7 + random() * 1.8
      context.beginPath()
      let x = -10
      let y = random() * size
      context.moveTo(x, y)
      while (x < size + 10) {
        x += 22 + random() * 20
        y += random() * 22 - 11
        context.lineTo(x, y)
      }
      context.stroke()
    }
  } else if (material.finish === 'fabric') {
    context.globalAlpha = 0.16
    for (let index = 0; index < size; index += 4) {
      context.fillStyle = index % 8 ? '#ffffff' : '#2f2923'
      context.fillRect(index, 0, 1, size)
      context.fillRect(0, index, size, 1)
    }
    context.globalAlpha = 0.1
    for (let dot = 0; dot < 1000; dot += 1) {
      context.fillStyle = random() > 0.5 ? '#ffffff' : '#1e1915'
      context.fillRect(random() * size, random() * size, 1.7, 1.7)
    }
  } else if (material.finish === 'leather') {
    context.globalAlpha = 0.2
    for (let pore = 0; pore < 900; pore += 1) {
      context.fillStyle = pore % 3 ? '#171513' : '#6c6258'
      const radius = 0.5 + random() * 1.2
      context.beginPath()
      context.arc(random() * size, random() * size, radius, 0, Math.PI * 2)
      context.fill()
    }
  } else if (material.finish === 'metal') {
    context.globalAlpha = 0.18
    for (let line = 0; line < 190; line += 1) {
      context.fillStyle = random() > 0.5 ? '#ffffff' : '#08090a'
      context.fillRect(0, random() * size, size, 0.6)
    }
  } else if (material.finish === 'paint') {
    context.globalAlpha = 0.075
    const image = context.getImageData(0, 0, size, size)
    for (let index = 0; index < image.data.length; index += 4) {
      const noise = Math.floor((random() - 0.5) * 20)
      image.data[index] += noise
      image.data[index + 1] += noise
      image.data[index + 2] += noise
    }
    context.putImageData(image, 0, 0)
  }
  context.globalAlpha = 1
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(material.finish === 'wood' ? 2.6 : 2, material.finish === 'fabric' ? 3 : 2)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

function PbrMaterial({
  material,
  selected,
  emphasis = 0.04,
}: {
  material: SceneMaterial
  selected: boolean
  emphasis?: number
}) {
  const texture = useMemo(
    () => createSurfaceTexture(material),
    [material.color, material.finish, material.metalness, material.name, material.roughness],
  )
  useEffect(() => () => texture?.dispose(), [texture])
  return (
    <meshPhysicalMaterial
      color={texture ? '#ffffff' : material.color}
      map={texture ?? undefined}
      roughness={material.roughness}
      metalness={material.metalness}
      clearcoat={material.finish === 'stone' || material.finish === 'glass' ? 0.34 : 0.08}
      clearcoatRoughness={material.finish === 'stone' ? 0.22 : 0.48}
      envMapIntensity={material.finish === 'metal' ? 1.45 : 0.9}
      sheen={material.finish === 'fabric' ? 0.38 : 0}
      sheenRoughness={0.78}
      emissive={selected ? '#d27c40' : '#000000'}
      emissiveIntensity={selected ? emphasis : 0}
    />
  )
}

function selectProps(item: SceneObject, onSelect: (id: string) => void) {
  return {
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      onSelect(item.id)
    },
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      document.body.style.cursor = 'default'
    },
    castShadow: true,
    receiveShadow: true,
  }
}

function GenericBox({ item, material, selected, onSelect }: ObjectProps) {
  const props = selectProps(item, onSelect)
  return (
    <mesh position={item.position} rotation={[0, item.rotation ?? 0, 0]} {...props}>
      <boxGeometry args={item.size} />
      <PbrMaterial material={material} selected={selected} emphasis={item.category === 'surface' ? 0.025 : 0.07} />
    </mesh>
  )
}

function TvWall({ item, material, selected, onSelect }: ObjectProps) {
  const props = selectProps(item, onSelect)
  return (
    <group position={item.position}>
      <RoundedBox args={item.size} radius={0.035} smoothness={4} {...props}>
        <PbrMaterial material={material} selected={selected} emphasis={0.07} />
      </RoundedBox>
      {material.finish === 'stone' && (
        <group position={[0, 0, item.size[2] / 2 + 0.006]}>
          <mesh rotation={[0, 0, -0.42]} position={[-item.size[0] * 0.18, 0.12, 0]}>
            <boxGeometry args={[item.size[0] * 0.62, 0.012, 0.006]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.13} />
          </mesh>
          <mesh rotation={[0, 0, 0.32]} position={[item.size[0] * 0.22, -0.22, 0]}>
            <boxGeometry args={[item.size[0] * 0.48, 0.01, 0.006]} />
            <meshBasicMaterial color="#6f625b" transparent opacity={0.13} />
          </mesh>
        </group>
      )}
    </group>
  )
}

function Sofa({ item, material, selected, onSelect }: ObjectProps) {
  const [width, height, depth] = item.size
  const props = selectProps(item, onSelect)
  const cushionWidth = (width - 0.28) / 3
  return (
    <group position={item.position} rotation={[0, item.rotation ?? 0, 0]} {...props}>
      <RoundedBox args={[width, height * 0.42, depth * 0.84]} radius={0.1} smoothness={4} position={[0, -height * 0.19, 0.02]} {...props}>
        <PbrMaterial material={material} selected={selected} emphasis={0.1} />
      </RoundedBox>
      <RoundedBox args={[width, height * 0.68, 0.2]} radius={0.09} smoothness={4} position={[0, height * 0.05, -depth * 0.39]} {...props}>
        <PbrMaterial material={material} selected={selected} emphasis={0.1} />
      </RoundedBox>
      {[-1, 1].map(side => (
        <RoundedBox
          key={side}
          args={[0.2, height * 0.72, depth * 0.98]}
          radius={0.08}
          smoothness={4}
          position={[side * (width / 2 - 0.09), height * 0.01, 0]}
          {...props}
        >
          <PbrMaterial material={material} selected={selected} emphasis={0.1} />
        </RoundedBox>
      ))}
      {[-1, 0, 1].map(index => (
        <RoundedBox
          key={index}
          args={[cushionWidth, height * 0.2, depth * 0.68]}
          radius={0.09}
          smoothness={4}
          position={[index * (cushionWidth + 0.045), height * 0.08, 0.06]}
          {...props}
        >
          <PbrMaterial material={material} selected={selected} emphasis={0.1} />
        </RoundedBox>
      ))}
    </group>
  )
}

function CoffeeTable({ item, material, selected, onSelect }: ObjectProps) {
  const [width, height, depth] = item.size
  const props = selectProps(item, onSelect)
  return (
    <group position={item.position} rotation={[0, item.rotation ?? 0, 0]} {...props}>
      <RoundedBox args={[width, 0.075, depth]} radius={0.045} smoothness={4} position={[0, height * 0.25, 0]} {...props}>
        <PbrMaterial material={material} selected={selected} emphasis={0.1} />
      </RoundedBox>
      {[-1, 1].flatMap(x => [-1, 1].map(z => (
        <mesh key={`${x}-${z}`} position={[x * width * 0.36, -height * 0.03, z * depth * 0.32]} {...props}>
          <cylinderGeometry args={[0.025, 0.025, height * 0.75, 12]} />
          <PbrMaterial material={material} selected={selected} emphasis={0.1} />
        </mesh>
      )))}
    </group>
  )
}

function TvConsole({ item, material, selected, onSelect }: ObjectProps) {
  const [width, height, depth] = item.size
  const props = selectProps(item, onSelect)
  return (
    <group position={item.position} {...props}>
      <RoundedBox args={[width, height, depth]} radius={0.05} smoothness={4} {...props}>
        <PbrMaterial material={material} selected={selected} emphasis={0.09} />
      </RoundedBox>
      {[-1, 0, 1].map(index => (
        <mesh key={index} position={[index * width * 0.31, 0, depth / 2 + 0.004]}>
          <boxGeometry args={[width * 0.27, height * 0.72, 0.012]} />
          <meshStandardMaterial color="#17191a" roughness={0.55} />
        </mesh>
      ))}
    </group>
  )
}

function Screen({ item, material, selected, onSelect }: ObjectProps) {
  const props = selectProps(item, onSelect)
  return (
    <group position={item.position} {...props}>
      <mesh {...props}>
        <boxGeometry args={item.size} />
        <PbrMaterial material={material} selected={selected} emphasis={0.08} />
      </mesh>
      <mesh position={[0, 0, item.size[2] / 2 + 0.006]}>
        <planeGeometry args={[item.size[0] * 0.94, item.size[1] * 0.9]} />
        <meshStandardMaterial color="#202e3d" roughness={0.22} metalness={0.15} emissive="#162a3c" emissiveIntensity={0.22} />
      </mesh>
    </group>
  )
}

function FloorLamp({ item, material, selected, onSelect }: ObjectProps) {
  const height = item.size[1]
  const props = selectProps(item, onSelect)
  return (
    <group position={item.position} {...props}>
      <mesh position={[0, -height * 0.46, 0]} {...props}>
        <cylinderGeometry args={[0.18, 0.21, 0.045, 32]} />
        <PbrMaterial material={material} selected={selected} emphasis={0.1} />
      </mesh>
      <mesh position={[0, -height * 0.02, 0]} {...props}>
        <cylinderGeometry args={[0.022, 0.026, height * 0.88, 16]} />
        <PbrMaterial material={material} selected={selected} emphasis={0.1} />
      </mesh>
      <mesh position={[0, height * 0.42, 0]} {...props}>
        <cylinderGeometry args={[0.18, 0.29, 0.34, 32, 1, true]} />
        <meshStandardMaterial
          color="#f3ddb4"
          roughness={0.86}
          side={THREE.DoubleSide}
          emissive={selected ? '#e77f38' : '#e9bd72'}
          emissiveIntensity={selected ? 0.36 : 0.22}
        />
      </mesh>
    </group>
  )
}

function Plant({ item, material, selected, onSelect }: ObjectProps) {
  const height = item.size[1]
  const props = selectProps(item, onSelect)
  return (
    <group position={item.position} {...props}>
      <mesh position={[0, -height * 0.31, 0]} {...props}>
        <cylinderGeometry args={[0.2, 0.16, height * 0.34, 24]} />
        <PbrMaterial material={material} selected={selected} emphasis={0.1} />
      </mesh>
      <mesh position={[0, height * 0.1, 0]} {...props}>
        <cylinderGeometry args={[0.026, 0.034, height * 0.56, 10]} />
        <meshStandardMaterial color="#566140" roughness={0.9} />
      </mesh>
      {[
        [-0.18, 0.2, 0.02, -0.45],
        [0.16, 0.28, 0.03, 0.5],
        [-0.04, 0.38, -0.04, 0.08],
        [0.02, 0.12, 0.15, -0.15],
      ].map(([x, y, z, rotation], index) => (
        <mesh key={index} position={[x, height * (0.2 + y), z]} rotation={[0.2, index * 0.9, rotation]} {...props}>
          <sphereGeometry args={[0.22, 24, 16]} />
          <meshStandardMaterial
            color="#42664d"
            roughness={0.86}
            emissive={selected ? '#8e5a32' : '#000000'}
            emissiveIntensity={selected ? 0.08 : 0}
          />
        </mesh>
      ))}
    </group>
  )
}

function SceneObjectView(props: ObjectProps) {
  if (props.item.type === 'tvWall') return <TvWall {...props} />
  if (props.item.type === 'sofa') return <Sofa {...props} />
  if (props.item.type === 'coffeeTable') return <CoffeeTable {...props} />
  if (props.item.type === 'tvConsole') return <TvConsole {...props} />
  if (props.item.type === 'tv') return <Screen {...props} />
  if (props.item.type === 'floorLamp') return <FloorLamp {...props} />
  if (props.item.type === 'plant') return <Plant {...props} />
  if (props.item.type === 'ceiling') {
    return (
      <mesh position={props.item.position} receiveShadow>
        <boxGeometry args={props.item.size} />
        <PbrMaterial material={props.material} selected={false} emphasis={0} />
      </mesh>
    )
  }
  if (props.item.type === 'rug') {
    const p = selectProps(props.item, props.onSelect)
    return (
      <RoundedBox
        args={[props.item.size[0], props.item.size[1], props.item.size[2]]}
        radius={0.02}
        smoothness={2}
        position={props.item.position}
        {...p}
      >
        <PbrMaterial material={props.material} selected={props.selected} emphasis={0.06} />
      </RoundedBox>
    )
  }
  return <GenericBox {...props} />
}

function SelectionRing({ item }: { item?: SceneObject }) {
  if (!item || item.category === 'surface' || item.type === 'tv') return null
  const radius = Math.max(item.size[0], item.size[2]) * 0.62
  return (
    <mesh position={[item.position[0], 0.045, item.position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius, radius + 0.035, 64]} />
      <meshBasicMaterial color="#d27c40" transparent opacity={0.8} depthWrite={false} />
    </mesh>
  )
}

function StudioEnvironment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = generator.fromScene(room, 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = 0.78
    room.dispose()
    generator.dispose()
    return () => {
      if (scene.environment === target.texture) scene.environment = null
      target.dispose()
    }
  }, [gl, scene])
  return null
}

function collisionObjects(scene: RoomScene) {
  return scene.objects.filter(
    item =>
      (item.type === 'roomWall' || item.type === 'tvWall' || item.category === 'furniture' || item.type === 'plant') &&
      item.type !== 'rug',
  )
}

function blockedAt(scene: RoomScene, x: number, z: number) {
  return collisionObjects(scene).some(item => {
    const halfX = item.size[0] / 2 + 0.2
    const halfZ = item.size[2] / 2 + 0.2
    return Math.abs(x - item.position[0]) < halfX && Math.abs(z - item.position[2]) < halfZ
  })
}

function spawnForSelectedRoom(scene: RoomScene, roomId?: string | null) {
  const floor = roomId ? scene.objects.find(item => item.type === 'floor' && item.roomId === roomId) : null
  if (!floor) return scene.spawn ?? { position: [0, 1.62, 1] as [number, number, number], yaw: 0 }
  const centerX = floor.position[0]
  const centerZ = floor.position[2]
  const halfX = floor.size[0] / 2
  const halfZ = floor.size[2] / 2
  const inset = 0.55
  const candidates: Array<[number, number]> = [
    [centerX - halfX + inset, centerZ + halfZ - inset],
    [centerX + halfX - inset, centerZ + halfZ - inset],
    [centerX - halfX + inset, centerZ - halfZ + inset],
    [centerX + halfX - inset, centerZ - halfZ + inset],
    [centerX, centerZ],
  ]
  const [x, z] = candidates.find(([candidateX, candidateZ]) => !blockedAt(scene, candidateX, candidateZ)) ?? [centerX, centerZ]
  const dx = centerX - x
  const dz = centerZ - z
  return {
    position: [x, 1.62, z] as [number, number, number],
    yaw: Math.atan2(-dx, -dz),
  }
}

function FirstPersonController({ scene, entryRoomId }: { scene: RoomScene; entryRoomId?: string | null }) {
  const { camera, gl } = useThree()
  const yaw = useRef(scene.spawn?.yaw ?? 0)
  const pitch = useRef(0)
  const keys = useRef<Record<string, boolean>>({})
  const dragging = useRef(false)
  const lastPointer = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const spawn = spawnForSelectedRoom(scene, entryRoomId)
    yaw.current = spawn.yaw
    pitch.current = 0
    camera.position.set(...spawn.position)
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 68
      camera.updateProjectionMatrix()
    }
    camera.rotation.order = 'YXZ'
    camera.rotation.set(0, spawn.yaw, 0)

    const canvas = gl.domElement
    const typing = (target: EventTarget | null) =>
      target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
    const down = (event: KeyboardEvent) => {
      if (typing(event.target)) return
      keys.current[event.code] = true
      if (event.code.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) event.preventDefault()
    }
    const up = (event: KeyboardEvent) => {
      keys.current[event.code] = false
    }
    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      dragging.current = true
      lastPointer.current = { x: event.clientX, y: event.clientY }
      canvas.setPointerCapture?.(event.pointerId)
    }
    const pointerMove = (event: PointerEvent) => {
      if (!dragging.current) return
      const dx = event.clientX - lastPointer.current.x
      const dy = event.clientY - lastPointer.current.y
      lastPointer.current = { x: event.clientX, y: event.clientY }
      yaw.current -= dx * 0.0034
      pitch.current = THREE.MathUtils.clamp(pitch.current - dy * 0.0028, -1.15, 1.15)
    }
    const pointerUp = (event: PointerEvent) => {
      dragging.current = false
      if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    }
    window.addEventListener('keydown', down, { passive: false })
    window.addEventListener('keyup', up)
    canvas.addEventListener('pointerdown', pointerDown)
    canvas.addEventListener('pointermove', pointerMove)
    canvas.addEventListener('pointerup', pointerUp)
    canvas.addEventListener('pointercancel', pointerUp)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointermove', pointerMove)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', pointerUp)
    }
  }, [camera, entryRoomId, gl, scene.id, scene.spawn?.yaw])

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05)
    if (keys.current.ArrowLeft) yaw.current += step * 1.75
    if (keys.current.ArrowRight) yaw.current -= step * 1.75
    camera.rotation.order = 'YXZ'
    camera.rotation.y = yaw.current
    camera.rotation.x = pitch.current
    camera.position.y = 1.62

    let forward = 0
    let strafe = 0
    if (keys.current.KeyW || keys.current.ArrowUp) forward += 1
    if (keys.current.KeyS || keys.current.ArrowDown) forward -= 1
    if (keys.current.KeyD) strafe += 1
    if (keys.current.KeyA) strafe -= 1
    if (!forward && !strafe) return
    const length = Math.hypot(forward, strafe)
    forward /= length
    strafe /= length
    const speed = 1.85
    const sin = Math.sin(yaw.current)
    const cos = Math.cos(yaw.current)
    const dx = (-sin * forward + cos * strafe) * speed * step
    const dz = (-cos * forward - sin * strafe) * speed * step
    const blocked = (x: number, z: number) =>
      blockedAt(scene, x, z)
    const nextX = camera.position.x + dx
    if (!blocked(nextX, camera.position.z)) camera.position.x = nextX
    const nextZ = camera.position.z + dz
    if (!blocked(camera.position.x, nextZ)) camera.position.z = nextZ
  })

  return null
}

function OverviewController({ scene }: { scene: RoomScene }) {
  const { camera } = useThree()
  const { width, depth } = scene.dimensions
  useEffect(() => {
    camera.position.set(width * 0.7, Math.max(width, depth) * 0.95, depth * 1.05)
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 45
      camera.updateProjectionMatrix()
    }
    camera.lookAt(0, 0.65, 0)
  }, [camera, depth, width])
  return (
    <OrbitControls
      makeDefault
      target={[0, 0.65, 0]}
      minDistance={4}
      maxDistance={Math.max(width, depth) * 2.5}
      minPolarAngle={0.28}
      maxPolarAngle={0.82}
      enableRotate
      enableZoom
      enablePan
      enableDamping
      dampingFactor={0.08}
    />
  )
}

function RoomHotspots({
  scene,
  onEnterRoom,
}: {
  scene: RoomScene
  onEnterRoom?: (roomId: string) => void
}) {
  const floors = scene.objects.filter(item => item.type === 'floor' && item.roomId)
  const colors = ['#cf7b43', '#5687a0', '#6e956c', '#ad7a9a', '#b69a55', '#777b80']
  return (
    <>
      {floors.map((floor, index) => (
        <group key={floor.id}>
          <mesh
            position={[floor.position[0], 0.031 + index * 0.0002, floor.position[2]]}
            rotation={[-Math.PI / 2, 0, 0]}
            onClick={event => {
              event.stopPropagation()
              if (floor.roomId) onEnterRoom?.(floor.roomId)
            }}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer'
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'default'
            }}
          >
            <planeGeometry args={[Math.max(0.2, floor.size[0] - 0.12), Math.max(0.2, floor.size[2] - 0.12)]} />
            <meshBasicMaterial color={colors[index % colors.length]} transparent opacity={0.18} depthWrite={false} />
          </mesh>
          <Html center position={[floor.position[0], 0.18, floor.position[2]]} distanceFactor={8}>
            <button
              type="button"
              className="room-hotspot-button"
              onClick={() => floor.roomId && onEnterRoom?.(floor.roomId)}
            >
              <strong>{floor.roomName}</strong>
              <span>点击进入第一人称</span>
            </button>
          </Html>
        </group>
      ))}
    </>
  )
}

function Room({ scene }: { scene: RoomScene }) {
  const { width, depth, height } = scene.dimensions
  return (
    <>
      <color attach="background" args={['#d8d1c7']} />
      <fog attach="fog" args={['#d8d1c7', 11, 23]} />
      <StudioEnvironment />
      <ambientLight intensity={0.32} />
      <hemisphereLight args={['#fff8ec', '#70675e', 0.62]} />
      <directionalLight
        castShadow
        position={[-width * 0.35, height * 2.8, depth * 0.9]}
        intensity={2.7}
        color="#fff2dd"
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
      >
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 0.1, 20]} />
      </directionalLight>
      <pointLight position={[width * 0.33, height * 0.68, -depth * 0.26]} color="#ffd2a0" intensity={5.5} distance={5.5} decay={2} />
      <ContactShadows
        position={[0, 0.016, 0]}
        opacity={0.34}
        scale={Math.max(width, depth) * 1.65}
        blur={2.3}
        far={4.5}
        resolution={512}
        color="#40362e"
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.095, 0]} receiveShadow>
        <planeGeometry args={[width + 9, depth + 9]} />
        <meshStandardMaterial color="#aaa095" roughness={1} />
      </mesh>
    </>
  )
}

function CaptureBridge() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    window.__museCaptureFinalView = () => {
      gl.render(scene, camera)
      return gl.domElement.toDataURL('image/png')
    }
    return () => {
      delete window.__museCaptureFinalView
    }
  }, [camera, gl, scene])
  return null
}

function SceneContents({
  scene,
  selectedId,
  onSelect,
  viewMode,
  entryRoomId,
  onEnterRoom,
}: {
  scene: RoomScene
  selectedId: string | null
  onSelect: (id: string | null) => void
  viewMode: ViewMode
  entryRoomId?: string | null
  onEnterRoom?: (roomId: string) => void
}) {
  const selected = scene.objects.find(item => item.id === selectedId)
  return (
    <>
      <Room scene={scene} />
      {scene.objects.filter(item => !(viewMode === 'overview' && item.type === 'ceiling')).map(item => (
        <SceneObjectView
          key={item.id}
          item={item}
          material={scene.materials[item.materialId]}
          selected={item.id === selectedId}
          onSelect={onSelect}
        />
      ))}
      {viewMode === 'overview' ? (
        <>
          <SelectionRing item={selected} />
          <RoomHotspots scene={scene} onEnterRoom={onEnterRoom} />
          <OverviewController scene={scene} />
        </>
      ) : (
        <FirstPersonController scene={scene} entryRoomId={entryRoomId} />
      )}
      <CaptureBridge />
    </>
  )
}

export function SceneCanvas({
  scene,
  selectedId,
  onSelect,
  viewMode = 'first-person',
  entryRoomId,
  onEnterRoom,
}: {
  scene: RoomScene
  selectedId: string | null
  onSelect: (id: string | null) => void
  viewMode?: ViewMode
  entryRoomId?: string | null
  onEnterRoom?: (roomId: string) => void
}) {
  const cameraPosition = useMemo<[number, number, number]>(
    () => scene.spawn?.position ?? [0, 1.62, 1],
    [scene.spawn],
  )
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: cameraPosition, fov: viewMode === 'overview' ? 45 : 68, near: 0.05, far: 80 }}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }}
      onPointerMissed={() => onSelect(null)}
    >
      <SceneContents scene={scene} selectedId={selectedId} onSelect={onSelect} viewMode={viewMode} entryRoomId={entryRoomId} onEnterRoom={onEnterRoom} />
    </Canvas>
  )
}
