> For the new standalone AWS app with Google sign-in, private cloud saves and analytics, use [docs/AWS_DEPLOYMENT.md](docs/AWS_DEPLOYMENT.md). The instructions below describe the older browser-local, prefixed-path deployment.

# Put Carnatic Etudes on violinvanga.com

The app is prepared for **https://www.violinvanga.com/carnatic/etudes**. Both the URL with and without a trailing slash are supported. This package does not change your existing domain, DNS, website, or cloud account.

## What is included

- Projects and named compositions, with save, reopen, rename, move, duplicate, title search, and full-library JSON backup/restore.
- The original notation, arrangement, playback, export, parchment, and walnut interface.
- Ready-to-upload files in `self-host/site/carnatic/etudes/` after packaging.
- An AWS CloudFront entry-path function and Firebase Hosting configuration.
- A dependency-free HTTP server and a Dockerfile for Cloud Run or another container host.
- Editable source and tests. No ChatGPT account or Sites runtime is needed on your own host.

## Where music is saved

**Compositions are stored in the browser on the current device and origin. They are not uploaded to AWS, GCP, or a shared database.** Hosting the app in a cloud account does not turn browser storage into cloud synchronization. There are no server-side user accounts or shared compositions in this version.

Before moving from the ChatGPT-hosted URL to your own domain:

1. Save any current draft using **Save** and choose a project.
2. Open **Projects** and choose **Download library backup**.
3. Open the app on your new domain, open **Projects**, and choose **Restore library backup**.

Restore merges projects and compositions and preserves existing saves. Conflicting saved versions are imported as separate copies. Keep the JSON file as a portable backup. Clearing site data or using a different browser does not retain browser-local saves.

For synchronized access from multiple devices, the next deployment step is an authenticated backend, for example Firebase Authentication with Firestore on GCP, or Cognito with an API and DynamoDB on AWS. That backend is not included or activated here; select the provider and authentication model before adding it.

## Run and package locally

Use a current Node.js 24 installation. No npm dependencies are required.

```sh
npm test
npm run package:self-host
npm run start:self-host
```

Open `http://localhost:8080/carnatic/etudes`. The static server also accepts `PORT` and `BASE_PATH`; the default base path is `/carnatic/etudes`.

`npm run package:self-host` creates `self-host/site/carnatic/etudes/` and `self-host/firebase.json`. The packaged HTML includes absolute asset URLs under the application prefix, so assets load correctly at the entry URL without a trailing slash while SVG icons and paper patterns keep their local fragment references. Do not upload source, tests, environment files, or Sites configuration as public website content.

## AWS: private S3 origin with CloudFront

Use this route when CloudFront fronts your existing website, or after configuring an appropriate front door for it. Use a private S3 origin with Origin Access Control. You do not need to make the bucket public.

1. Build the package, choose the bucket, and upload only the application prefix. Replace the example values with your account's real names:

```sh
aws s3 sync self-host/site/carnatic/etudes/ s3://YOUR_BUCKET/carnatic/etudes/ --cache-control no-cache
```

2. Add the bucket as an origin in your existing CloudFront distribution if it is not already present. Its origin path should not add another `/carnatic/etudes` prefix: the object keys already include that prefix.
3. Add two ordered cache behaviors, `/carnatic/etudes` and `/carnatic/etudes/*`, pointing at this origin. Keep the website's existing default behavior and other routes. Use HTTPS and GET/HEAD for these static assets.
4. Create and publish a CloudFront Function with `deploy/aws/route-etudes.js`. Associate it with the **viewer request** event of both app behaviors. It rewrites only the two entry URLs to the packaged index file and leaves asset URLs and unrelated website routes unchanged.
5. After a later asset update, invalidate `/carnatic/etudes` and `/carnatic/etudes/*` in this distribution.

The bucket policy and OAC must be configured for the real distribution/account. Do not replace an existing distribution or its default origin with this app's origin.

## GCP: Firebase Hosting

The build creates a complete **app-only** Firebase Hosting folder at `self-host/`.

For a new test Hosting site, after signing into the Firebase CLI and selecting your GCP/Firebase project:

```sh
cd self-host
npx firebase-tools deploy --only hosting --project YOUR_FIREBASE_PROJECT_ID
```

The generated configuration serves the application at `/carnatic/etudes`, rewrites the two entry URLs to the correct index, and includes cache and content-type headers.

**If your existing domain is already on Firebase Hosting, merge the application folder and these rules into the existing website project. Do not deploy this app-only folder over the existing live website.** Its other pages must remain in the existing public directory and deployment.

If your existing website uses a different host, connecting the entire `www` hostname to this new Firebase site would affect the rest of the website. Keep its current hosting until the routing plan is selected.

## GCP Cloud Run or another container service

The included container serves the app only under `/carnatic/etudes` and exposes `/healthz`. It listens on `0.0.0.0` and the `PORT` environment variable (default 8080).

```sh
docker build -t carnatic-etudes .
docker run --rm -p 8080:8080 carnatic-etudes
```

For a GCP project where you are authorized to create a publicly accessible static app service:

```sh
gcloud run deploy carnatic-etudes --source . --project YOUR_GCP_PROJECT_ID --region YOUR_REGION --allow-unauthenticated
```

This deploys the app's code and static assets. Saved music remains in each visitor's browser. It does not create a database or move compositions into the container filesystem.

To reach the service at the exact `www.violinvanga.com/carnatic/etudes` URL, the existing website's reverse proxy/load balancer must route that path to Cloud Run, forwarding the original path. DNS selects a hostname, not a path. Do not repoint the whole `www` hostname just to add this page.

## Information needed for the final domain deployment

- Which provider currently hosts `www.violinvanga.com`?
- Should the app live in AWS or GCP, and which existing project/account and region should it use?
- Is browser-local saving sufficient, or should saved compositions synchronize after sign-in?

The app and package are ready for review; the custom-domain deployment needs the selected account and existing website routing configuration.

## Official deployment references

- [AWS CloudFront cache behavior paths and origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesCacheBehavior.html)
- [AWS CloudFront function examples](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/service_code_examples_cloudfront_functions_examples.html)
- [Firebase Hosting configuration and rewrite priority](https://firebase.google.com/docs/hosting/full-config)
- [Cloud Run container runtime contract](https://docs.cloud.google.com/run/docs/container-contract)
