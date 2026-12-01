import { DirectionalLight, HemisphereLight, PMREMGenerator, type Scene, type Texture, type WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

/** Soft studio lighting that works offline (no HDR file to download); returns the environment map to dispose. */
export function addStudioLighting(renderer: WebGLRenderer, scene: Scene): Texture {
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  pmrem.dispose()
  scene.environment = environment
  scene.add(new HemisphereLight(0xffffff, 0x8d8d8d, 0.8))
  const key = new DirectionalLight(0xffffff, 1.2)
  key.position.set(3, 5, 4)
  scene.add(key)
  return environment
}
