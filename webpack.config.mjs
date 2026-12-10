import MiniCssExtractPlugin from 'mini-css-extract-plugin'
import path from 'path'
import webpack from 'webpack'
import TerserPlugin from 'terser-webpack-plugin'
import dotenv from 'dotenv'

const __dirname = path.dirname(new URL(import.meta.url).pathname)

dotenv.config({ path: path.join(__dirname, './.env'), quiet: true })

console.log('Building interactive-map as an npm package', new Date().toLocaleTimeString(), '\n')

// chunk.runtime can be a string or a Set of entrypoint names depending on how the chunk is reached
const belongsToMapRuntime = (runtime) => {
  if (!runtime) return false
  return typeof runtime === 'string' ? runtime === 'map' : [...runtime].includes('map')
}

const clientConfig = (isProduction) => ({
  name: 'client',
  entry: {
    application: [
      path.join(__dirname, 'client/sass/application.scss')
    ],
    map: [
      path.join(__dirname, 'client/js/map/index.js'),
      path.join(__dirname, 'client/sass/map/index.scss')
    ],
    'check-your-details': [
      path.join(__dirname, 'client/js/check-your-details/index.js'),
      path.join(__dirname, 'client/sass/check-your-details/index.scss')
    ],
    core: [
      path.join(__dirname, 'client/js/core.js')
    ],
    'product-1-spinner': [
      path.join(__dirname, 'client/js/modules/product-1-spinner.js')
    ],
    'upload-shape-file': [
      path.join(__dirname, 'client/js/upload-file/upload-file-client.js')
    ]
  },
  // production is minified without maps, development emits source maps to aid debugging
  devtool: isProduction ? false : 'source-map',
  mode: isProduction ? 'production' : 'development',
  output: {
    filename: (pathData) => pathData.chunk.name === 'map' ? 'map/[name].js' : '[name].js',
    // async chunks pulled in by the map entry (e.g. dynamic imports) also land in map/
    chunkFilename: (pathData) => belongsToMapRuntime(pathData.chunk.runtime) ? 'map/[name].js' : '[name].js',
    path: path.resolve(__dirname, 'build/client')
  },
  optimization: {
    splitChunks: {
      chunks: () => false
    }
  },
  plugins: [
    new webpack.IgnorePlugin({ resourceRegExp: /^(ol)(\/|$)/ }),
    new MiniCssExtractPlugin({
      filename: (pathData) => pathData.chunk.name === 'map' ? 'map/[name].css' : '[name].css',
      chunkFilename: (pathData) => belongsToMapRuntime(pathData.chunk.runtime) ? 'map/[name].css' : '[name].css'
    }), {
      apply: (compiler) => {
        compiler.hooks.done.tap('LogBuildComplete', () => {
          console.log('Finished building interactive-map', new Date().toLocaleTimeString(), '\n')
        })
      }
    }

  ],
  module: {
    rules: [
      {
        test: /\.jsx?$/i,
        exclude: /node_modules\/(?!@defra\/fmp-map)/,
        loader: 'babel-loader'
      },
      {
        test: /\.s?css$/i,
        use: [
          MiniCssExtractPlugin.loader,
          'css-loader',
          'sass-loader'
        ]
      },
      { // Not Required anymore as the svgs are embedded inline
        test: /\.(jpg|png)$/,
        use: {
          loader: 'url-loader'
        }
      },
      {
        test: /\.jsx?$/,
        use: ['magic-comments-loader'],
        exclude: /node_modules/
      }
    ]
  },
  resolve: {
    extensions: ['.jsx', '.js'],
    alias: {
      // Redirect react imports to preact/compat so the dev build is consistent
      // with the ESM dist, which externalises preact and aliases react at build time.
      // Without this, the ESM dist chunks run on preact while the rest of the app
      // runs on React — two incompatible reconcilers sharing one component tree.
      react: path.resolve(__dirname, 'node_modules/preact/compat'),
      'react-dom/client': path.resolve(__dirname, 'node_modules/preact/compat/client'),
      'react-dom': path.resolve(__dirname, 'node_modules/preact/compat'),
      'react/jsx-runtime': path.resolve(__dirname, 'node_modules/preact/jsx-runtime'),
      '/assets': path.resolve(__dirname, 'node_modules/govuk-frontend/dist/govuk/assets')
    }
  },
  ignoreWarnings: [
    {
      /* ignore scss warnings for now */
      module: /\.scss/
    }
  ],
  target: ['web', 'es5'],
  performance: {
    // hints: false,
    maxEntrypointSize: 2048000,
    maxAssetSize: 2048000
  }
})

// Bundles the hapi server (index.js and ./server) into build/server. Third party packages stay external
// and are loaded from node_modules at runtime. Views are copied alongside by bin/copy-assets
const serverConfig = (isProduction) => ({
  name: 'server',
  entry: {
    index: path.join(__dirname, 'index.js')
  },
  devtool: isProduction ? false : 'source-map',
  mode: isProduction ? 'production' : 'development',
  target: 'node',
  node: {
    // keep the runtime __dirname (build/server) so server/paths.js can locate views and client assets
    __dirname: false
  },
  output: {
    filename: '[name].js',
    path: path.resolve(__dirname, 'build/server')
  },
  externals: [
    ({ request }, callback) => {
      const isBareModule = !request.startsWith('.') && !path.isAbsolute(request)
      return isBareModule ? callback(null, `commonjs ${request}`) : callback()
    }
  ],
  plugins: [
    new webpack.DefinePlugin({ 'process.env.FMP_BUNDLED': JSON.stringify('true') })
  ],
  optimization: {
    // keep function names so logs and stack traces remain meaningful
    minimizer: [new TerserPlugin({ terserOptions: { keep_fnames: true } })]
  },
  performance: { hints: false }
})

export default (env, argv) => {
  const isProduction = argv.mode === 'production'
  return [clientConfig(isProduction), serverConfig(isProduction)]
}
