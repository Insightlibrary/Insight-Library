import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import s3 from "../config/b2.js";

export async function uploadPrivateObject({ key, body, contentType }) {
  await s3.send(new PutObjectCommand({
    Bucket: process.env.B2_BUCKET_NAME,
    Key: key,
    Body: body,
    ContentType: contentType,
  }));
  return key;
}

export async function getPrivateObject(key, options = {}) {
  return s3.send(new GetObjectCommand({
    Bucket: process.env.B2_BUCKET_NAME,
    Key: key,
    ...options
  }));
}
