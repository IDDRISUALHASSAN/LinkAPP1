import { File } from "expo-file-system";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { Image, Platform } from "react-native";

const MAX_DIMENSION = 1024;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function getImageDimensions(uri) {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

function getResizeAction(width, height, maxDimension) {
  const longestSide = Math.max(width, height);
  if (longestSide <= maxDimension) return null;

  const scale = maxDimension / longestSide;
  return {
    resize: {
      width: Math.round(width * scale),
      height: Math.round(height * scale),
    },
  };
}

async function getFileSize(uri) {
  if (Platform.OS === "web") {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error("Could not verify the processed photo size.");
    }
    return (await response.blob()).size;
  }

  return new File(uri).size;
}

async function processImage(uri, width, height, rotation, maxDimension, quality) {
  const actions = [];
  const resizeAction = getResizeAction(width, height, maxDimension);
  if (resizeAction) actions.push(resizeAction);

  const normalizedRotation = ((rotation % 360) + 360) % 360;
  if (normalizedRotation) actions.push({ rotate: normalizedRotation });

  return manipulateAsync(uri, actions, {
    compress: quality,
    format: SaveFormat.JPEG,
  });
}

export async function prepareProfilePictureForUpload(uri, rotation = 0) {
  if (!uri) {
    throw new Error("Image required");
  }

  const { width, height } = await getImageDimensions(uri);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    throw new Error("Could not read the selected photo dimensions.");
  }

  let processed = await processImage(uri, width, height, rotation, MAX_DIMENSION, 0.85);
  let fileSize = await getFileSize(processed.uri);

  if (fileSize > MAX_FILE_SIZE_BYTES) {
    processed = await processImage(uri, width, height, rotation, 768, 0.68);
    fileSize = await getFileSize(processed.uri);
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    throw new Error("Could not verify the processed photo size.");
  }
  if (fileSize > MAX_FILE_SIZE_BYTES) {
    throw new Error("Could not compress this photo below the 5 MB upload limit.");
  }

  return processed.uri;
}
