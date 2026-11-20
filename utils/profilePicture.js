import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

export async function prepareProfilePictureForUpload(uri, rotation = 0) {
  if (!uri) {
    throw new Error("Image required");
  }
  if (rotation % 360 === 0) {
    return uri;
  }

  const image = ImageManipulator.manipulate(uri).rotate(rotation);
  const renderedImage = await image.renderAsync();
  const result = await renderedImage.saveAsync({
    compress: 0.92,
    format: SaveFormat.JPEG,
  });
  return result.uri;
}
