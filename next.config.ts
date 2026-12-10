import type { NextConfig } from 'next'

import withPWAInit from '@ducanh2912/next-pwa'
import { withSentryConfig } from '@sentry/nextjs/config'
import type { RuleSetRule } from 'webpack'

import {
  DEFAULT_SERVER_ACTION_BODY_SIZE_LIMIT,
  IS_PROD,
} from './config/constants/main'
import { SVG_REGEXP } from './config/constants/regexp'

const nextConfig: NextConfig = {
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.googleusercontent.com', // Google
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.githubusercontent.com', // GitHub
        port: '',
        pathname: '/**',
      },
    ],
  },
  webpack: (config) => {
    // Grab the existing rule that handles SVG imports.
    // Docs: https://react-svgr.com/docs/next
    const fileLoaderRule = config.module.rules.find(
      (rule: RuleSetRule) =>
        rule.test instanceof RegExp && rule.test.test('.svg'),
    )

    config.module.rules.push(
      // Reapply the existing rule, but only for svg imports ending in ?url
      {
        ...fileLoaderRule,
        test: SVG_REGEXP,
        resourceQuery: /url/, // *.svg?url
      },
      // Convert all other *.svg imports to React components.
      {
        test: SVG_REGEXP,
        issuer: fileLoaderRule.issuer,
        resourceQuery: { not: [...fileLoaderRule.resourceQuery.not, /url/] }, // exclude if *.svg?url
        use: ['@svgr/webpack'],
      },
    )

    // Modify the file loader rule to ignore *.svg, since we have it handled now.
    fileLoaderRule.exclude = SVG_REGEXP

    return config
  },
  turbopack: {
    resolveExtensions: ['.mdx', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'],
  },
  experimental: {
    optimizePackageImports: [
      '@heroui/react',
      'framer-motion',
      'tailwind-merge',
      'resend',
      'react-confetti',
      'emoji-regex',
      'emoji-picker-react',
      'compressorjs',
      'heic2any',
      'react-highlight-words',
      'react-hot-toast',
    ],
    serverActions: {
      bodySizeLimit: DEFAULT_SERVER_ACTION_BODY_SIZE_LIMIT,
    },
  },
  // browserDebugInfoInTerminal: true,
  typedRoutes: false,
  allowedDevOrigins: ['local-origin.dev', '*.local-origin.dev'],
}

const withPWA = withPWAInit({
  dest: 'public',
  customWorkerSrc: 'worker',
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  extendDefaultRuntimeCaching: true,
  disable: !IS_PROD,
})

export default withSentryConfig(withPWA(nextConfig), {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: 'explend-app',

  project: 'explend-app',

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: false,

  // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  // tunnelRoute: "/monitoring",

  // Hides source maps from generated client bundles.
  sourcemaps: {
    disable: true,
  },

  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore (The type definitions for @sentry/nextjs are currently incomplete and do not include the `webpack` option, but it is supported by the plugin.)
  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },

  telemetry: false,
})
