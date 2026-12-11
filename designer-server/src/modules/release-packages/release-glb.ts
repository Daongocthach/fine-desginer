import { Logger } from '@nestjs/common';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
} from '@gltf-transform/extensions';
import { dedup, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const logger = new Logger('ReleaseGlb');

/** Smaller files are not worth the decoding step. */
const MIN_BYTES = 64 * 1024;

/**
 * GLB copy of a release (runtime `dist/media/`), compressed with
 * EXT_meshopt_compression: the runtime downloads and parses it much faster
 * (its GLTFLoader has the meshopt decoder). Lossless: vertex data is neither
 * quantized nor filtered, and nodes, meshes and materials (names, hierarchy,
 * transforms, i.e. the part keys and joints of the viewer) stay as they are;
 * only the vertex order and duplicate accessors change. The uploaded file is
 * not touched (the server reads its geometry). Anything that fails, or does
 * not get smaller, keeps the original.
 */
export async function compressReleaseGlb(content: Buffer): Promise<Buffer> {
  if (content.length < MIN_BYTES) return content;
  try {
    await MeshoptEncoder.ready;
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
    const document = await io.readBinary(new Uint8Array(content));
    const root = document.getRoot();
    if (
      root
        .listExtensionsUsed()
        .some((ext) => ext.extensionName.includes('draco'))
    )
      return content;
    await document.transform(
      dedup({ propertyTypes: [PropertyType.ACCESSOR] }),
      reorder({ encoder: MeshoptEncoder, target: 'size' }),
    );
    document
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({
        method: EXTMeshoptCompression.EncoderMethod.QUANTIZE,
      });
    const output = Buffer.from(await io.writeBinary(document));
    if (output.length >= content.length) return content;
    logger.log(
      `GLB compressed for the runtime: ${content.length} B -> ${output.length} B`,
    );
    return output;
  } catch (error) {
    logger.warn(
      `GLB kept uncompressed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return content;
  }
}
