import { Mesh, MeshStandardMaterial, type Material, type Object3D, type Texture } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import type { Model3DFormat } from '../../types'

const DEFAULT_MESH_COLOR = 0x8f9bb0

/** Loads a model file: GLB as its scene, OBJ as a group, STL as one mesh named `name`. */
export async function loadModelFile(url: string, format: Model3DFormat, name: string): Promise<Object3D> {
  if (format === 'stl') {
    const geometry = await new STLLoader().loadAsync(url)
    geometry.computeVertexNormals()
    const color = geometry.hasAttribute('color') ? undefined : DEFAULT_MESH_COLOR
    const mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({ color, vertexColors: color === undefined, metalness: 0.1, roughness: 0.6 }),
    )
    mesh.name = name
    return mesh
  }
  if (format === 'obj') return new OBJLoader().loadAsync(url)
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  return (await loader.loadAsync(url)).scene
}

export function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

/** Frees the geometry, materials and textures below `root`. */
export function disposeObject(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry?.dispose()
    for (const material of materialsOf(object)) {
      for (const value of Object.values(material))
        if ((value as Texture | null)?.isTexture) (value as Texture).dispose()
      material.dispose()
    }
  })
}
