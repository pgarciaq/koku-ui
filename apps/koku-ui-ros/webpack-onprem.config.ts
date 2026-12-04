import { DynamicRemotePlugin } from '@openshift/dynamic-plugin-sdk-webpack';
import CopyWebpackPlugin from 'copy-webpack-plugin';
import CssMinimizerPlugin from 'css-minimizer-webpack-plugin';
import MiniCssExtractPlugin from 'mini-css-extract-plugin';
import path from 'path';
import TerserJSPlugin from 'terser-webpack-plugin';
import type { Configuration } from 'webpack';
import { DefinePlugin } from 'webpack';

import { FeatureToggleType } from './src/components/featureToggle/featureToggleType';

const NODE_ENV = (process.env.NODE_ENV || 'development') as Configuration['mode'];

const onpremDepsSrc = path.resolve(__dirname, '../../libs/onprem-cloud-deps/src');

const srcDir = path.resolve(__dirname, './src');
const distDir = path.resolve(__dirname, './dist');

const exposedModules = {
  './DecaySettings': './src/fed-modules/decaySettingsWrapper.tsx',
  './FleetHeatmap': './src/fed-modules/fleetHeatmapWrapper.tsx',
  './FleetSummaryCards': './src/fed-modules/fleetSummaryCardsWrapper.tsx',
  './HistoryExplorer': './src/fed-modules/historyExplorerWrapper.tsx',
  './OptimizationsBadge': './src/fed-modules/optimizationsBadgeWrapper.tsx',
  './OptimizationsBreakdown': './src/fed-modules/optimizationsBreakdownWrapper.tsx',
  './OptimizationsDetails': './src/fed-modules/optimizationsDetailsWrapper.tsx',
  './OptimizationsDetailsTitle': './src/fed-modules/optimizationsDetailsTitleWrapper.tsx',
  './OptimizationsGpuBadge': './src/fed-modules/optimizationsGpuBadgeWrapper.tsx',
  './OptimizationsGpuDetails': './src/fed-modules/optimizationsGpuDetailsWrapper.tsx',
  './OptimizationsHcpBadge': './src/fed-modules/optimizationsHcpBadgeWrapper.tsx',
  './OptimizationsLink': './src/fed-modules/optimizationsLinkWrapper.tsx',
  './OptimizationsNamespacesBadge': './src/fed-modules/optimizationsNamespacesBadgeWrapper.tsx',
  './OptimizationsNodesBadge': './src/fed-modules/optimizationsNodesBadgeWrapper.tsx',
  './OptimizationsQuotaBadge': './src/fed-modules/optimizationsQuotaBadgeWrapper.tsx',
  './OptimizationsQuotaDetails': './src/fed-modules/optimizationsQuotaDetailsWrapper.tsx',
  './OptimizationsStorageBadge': './src/fed-modules/optimizationsStorageBadgeWrapper.tsx',
  './OptimizationsStorageDetails': './src/fed-modules/optimizationsStorageDetailsWrapper.tsx',
  './OptimizationsSummary': './src/fed-modules/optimizationsSummaryWrapper.tsx',
  './OptimizationsTabSummaryBanner': './src/fed-modules/optimizationsTabSummaryBannerWrapper.tsx',
  './OptimizationsTable': './src/fed-modules/optimizationsTableWrapper.tsx',
  './OptimizationsVmsBadge': './src/fed-modules/optimizationsVmsBadgeWrapper.tsx',
  './QualityDashboard': './src/fed-modules/qualityDashboardWrapper.tsx',
  './SavingsWaterfallChart': './src/fed-modules/savingsWaterfallChartWrapper.tsx',
  './SnapshotSettings': './src/fed-modules/snapshotSettingsWrapper.tsx',
};

const config: Configuration = {
  entry: Object.values(exposedModules),
  mode: NODE_ENV,
  devtool: 'source-map',
  module: {
    rules: [
      {
        test: /\.(jsx?|tsx?)$/,
        exclude: /node_modules\/(?!@koku-ui)/,
        use: [
          {
            loader: 'ts-loader',
            options: {
              configFile: 'tsconfig-onprem.json',
              allowTsInNodeModules: true,
            },
          },
        ],
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
      {
        test: /\.s[ac]ss$/i,
        use: ['style-loader', 'css-loader', 'sass-loader'],
      },
      {
        test: /\.svg$/,
        type: 'asset/resource',
      },
      {
        test: /\.(ttf|eot|woff|woff2)$/,
        type: 'asset/resource',
        include: [
          path.resolve(__dirname, 'src'),
          path.resolve(__dirname, '../../node_modules/patternfly/dist/fonts'),
          path.resolve(__dirname, '../../node_modules/@patternfly/react-core/dist/styles/assets/fonts'),
          path.resolve(__dirname, '../../node_modules/@patternfly/react-core/dist/styles/assets/pficon'),
          path.resolve(__dirname, '../../node_modules/@patternfly/patternfly/assets/fonts'),
          path.resolve(__dirname, '../../node_modules/@patternfly/patternfly/assets/pficon'),
        ],
      },
      {
        test: /\.(jpg|jpeg|png|gif)$/i,
        type: 'asset/resource',
        include: [
          path.resolve(__dirname, 'src'),
          path.resolve(__dirname, '../../node_modules/patternfly'),
          path.resolve(__dirname, '../../node_modules/@patternfly/patternfly/assets/images'),
          path.resolve(__dirname, '../../node_modules/@patternfly/react-styles/css/assets/images'),
          path.resolve(__dirname, '../../node_modules/@patternfly/react-core/dist/styles/assets/images'),
        ],
      },
    ],
  },
  output: {
    filename: '[name].bundle-[contenthash].js',
    path: distDir,
    publicPath: '/costManagementRos/',
    chunkFilename: '[name].bundle-[contenthash].js',
  },
  plugins: [
    new CopyWebpackPlugin({
      patterns: [
        {
          from: path.join(srcDir, 'locales'),
          to: path.join(distDir, 'locales'),
        },
      ],
    }),
    new DynamicRemotePlugin({
      extensions: [],
      sharedModules: {
        react: { singleton: true, requiredVersion: '*' },
        'react-dom': { singleton: true, requiredVersion: '*' },
        'react-redux': { singleton: true, requiredVersion: '*' },
        'react-router-dom': { singleton: true, requiredVersion: '*' },
        '@scalprum/react-core': { singleton: true, requiredVersion: '*' },
        '@openshift/dynamic-plugin-sdk': { singleton: true, requiredVersion: '*' },
      },
      pluginMetadata: {
        name: 'costManagementRos',
        version: '1.0.0',
        exposedModules,
      },
    }),
    new DefinePlugin({
      'process.env.KOKU_UI_COMMITHASH': undefined,
      'process.env.KOKU_UI_PKGNAME': undefined,
      'process.env.ONPREM_UNLEASH_FLAGS': JSON.stringify(
        process.env.ONPREM_UNLEASH_FLAGS?.trim() || [FeatureToggleType.boxPlot, FeatureToggleType.projectLink].join(',')
      ),
    }),
  ],
  resolve: {
    extensions: ['.js', '.ts', '.tsx', '.jsx'],
    cacheWithContext: false,
    modules: [srcDir, path.resolve(__dirname, './node_modules'), path.resolve(__dirname, '../../node_modules')],
    alias: {
      '@redhat-cloud-services': onpremDepsSrc,
      '@unleash': path.join(onpremDepsSrc, 'unleash'),
    },
  },
};

/* Production settings */
if (NODE_ENV === 'production') {
  config.optimization = {
    minimizer: [
      new TerserJSPlugin({}),
      new CssMinimizerPlugin({
        minimizerOptions: {
          preset: ['default', { mergeLonghand: false }],
        },
      }),
    ],
  };
  config.plugins?.push(
    new MiniCssExtractPlugin({
      filename: '[name]-[contenthash].css',
      chunkFilename: '[name].bundle-[contenthash].css',
    })
  );
  config.devtool = 'source-map';
}

export default config;
