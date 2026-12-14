# AWS Cloud Setup Guide

1. **AWS S3**: Create a private bucket for uploaded notes. The backend proxies uploads, previews, and downloads, so bucket CORS and public access are not required.
2. **AWS RDS (MySQL 8.0)**: Provision a managed MySQL instance and run `database/schema.sql`.
3. **AWS EC2**: Host `backend/` behind Nginx with HTTPS (Let's Encrypt) and set `DB_CLIENT=mysql`, `STORAGE_PROVIDER=s3`, `AWS_REGION`, and `AWS_BUCKET_NAME` in `.env`.
4. **IAM**: Attach an instance role with `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` permissions for the bucket's objects. The AWS SDK uses the standard credential chain, including IAM roles; do not commit access keys.

Uploads are staged locally for file-signature checks, then stored in S3. Note metadata records the storage provider and object key, so existing local-disk notes continue to be served from local storage after S3 is enabled. Migrate existing files separately before removing their local disk.

For Docker Compose, set `STORAGE_PROVIDER`, `AWS_REGION`, and `AWS_BUCKET_NAME` in a root `.env` file. Local development may use the standard AWS credential environment variables there; production should use an IAM role.
