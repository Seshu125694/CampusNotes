const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} = require('@aws-sdk/client-s3');

let s3Client;

function ensureDirectory(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Generates a minimal valid PDF 1.4 document with clean readable text so
 * seeded academic notes download and open cleanly in any PDF viewer.
 */
function buildSamplePdfBuffer(title, subtitle, bodyLines) {
  const escapePdfText = (str) =>
    String(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[^\x20-\x7E]/g, ' ');

  const lines = [
    'BT',
    '/F1 18 Tf',
    '54 740 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -24 Td',
    `(${escapePdfText(subtitle)}) Tj`,
    '0 -24 Td',
    '/F1 10 Tf',
  ];

  for (const line of bodyLines) {
    lines.push('0 -16 Td');
    lines.push(`(${escapePdfText(line)}) Tj`);
  }
  lines.push('ET');

  const streamContent = lines.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

function resolveFilePath(storageKey) {
  const uploadsRoot = path.resolve(env.uploadsDir);
  const resolved = path.resolve(uploadsRoot, storageKey);
  const relativePath = path.relative(uploadsRoot, resolved);
  if (relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
    throw new Error('Invalid storage key');
  }
  return resolved;
}

function getProvider(provider = env.storageProvider) {
  if (provider !== 'local' && provider !== 's3') {
    throw new Error(`Unsupported storage provider: ${provider}`);
  }
  return provider;
}

function getS3BucketName() {
  if (!env.awsBucketName) {
    throw new Error('AWS_BUCKET_NAME is required when STORAGE_PROVIDER=s3');
  }
  return env.awsBucketName;
}

function getS3Client() {
  if (!s3Client) {
    const config = { region: env.awsRegion };
    if (env.s3Endpoint) {
      config.endpoint = env.s3Endpoint;
    }
    if (env.s3ForcePathStyle) {
      config.forcePathStyle = true;
    }
    s3Client = new S3Client(config);
  }
  return s3Client;
}

function isMissingS3Object(err) {
  return err.name === 'NoSuchKey' || err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404;
}

async function storeUploadedFile(filePath, storageKey, contentType) {
  if (getProvider() === 'local') return storageKey;
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: getS3BucketName(),
      Key: storageKey,
      Body: await fs.promises.readFile(filePath),
      ContentType: contentType,
    })
  );
  return storageKey;
}

async function storeFileBuffer(storageKey, fileBuffer, contentType) {
  if (getProvider() === 's3') {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: getS3BucketName(),
        Key: storageKey,
        Body: fileBuffer,
        ContentType: contentType,
      })
    );
    return;
  }

  const filePath = resolveFilePath(storageKey);
  ensureDirectory(path.dirname(filePath));
  await fs.promises.writeFile(filePath, fileBuffer);
}

async function getStoredFile(storageProvider, storageKey) {
  if (getProvider(storageProvider) === 's3') {
    try {
      const result = await getS3Client().send(
        new GetObjectCommand({
          Bucket: getS3BucketName(),
          Key: storageKey,
        })
      );
      if (!result.Body) return null;
      return Buffer.from(await result.Body.transformToByteArray());
    } catch (err) {
      if (isMissingS3Object(err)) return null;
      throw err;
    }
  }

  const filePath = resolveFilePath(storageKey);
  try {
    return await fs.promises.readFile(filePath);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function deleteStoredFile(storageKey, storageProvider = env.storageProvider) {
  if (!storageKey) return;

  if (getProvider(storageProvider) === 's3') {
    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: getS3BucketName(),
        Key: storageKey,
      })
    );
    return;
  }

  try {
    await fs.promises.unlink(resolveFilePath(storageKey));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

async function removeTempFile(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

function validateStorageConfiguration() {
  if (getProvider() === 's3') getS3BucketName();
}

function getStorageMetadata() {
  const provider = getProvider();
  return {
    provider,
    bucket: provider === 's3' ? getS3BucketName() : 'local-disk',
    region: env.awsRegion,
  };
}

module.exports = {
  ensureDirectory,
  buildSamplePdfBuffer,
  resolveFilePath,
  storeUploadedFile,
  storeFileBuffer,
  getStoredFile,
  deleteStoredFile,
  removeTempFile,
  validateStorageConfiguration,
  getStorageMetadata,
};
