/** Test helper: download one backup object to a local file. */
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { writeFileSync } from "node:fs";
import { s3 } from "../lib/backup-common.mts";

const [key, file] = process.argv.slice(2);
const o = await s3().send(new GetObjectCommand({ Bucket: process.env.BACKUP_S3_BUCKET!, Key: key }));
writeFileSync(file, Buffer.from(await o.Body!.transformToByteArray()));
