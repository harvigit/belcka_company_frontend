// The live deploy script (/var/www/deploy-belcka.sh) sets SKIP_BUILD_CHECKS=1 and runs
// the same checks itself (tsc with its incremental cache + next lint) before the new
// build goes live, so nothing is skipped; they just run much faster there.
// Every other build (local, dev deploy) keeps the normal checks inside next build.
const skipBuildChecks = process.env.SKIP_BUILD_CHECKS === '1';

const nextConfig = {
    reactStrictMode: false,
    images: { unoptimized: true },
    eslint: { ignoreDuringBuilds: skipBuildChecks },
    typescript: { ignoreBuildErrors: skipBuildChecks },
    // distDir: 'dist',
};
export default nextConfig;
