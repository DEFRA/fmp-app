import MiniCssExtractPlugin from 'mini-css-extract-plugin'
import path from 'path'
import { fileURLToPath } from 'url'
import webpack from 'webpack'
import dotenv from 'dotenv'

const __dirname = path.dirname(new URL(import.meta.url).pathname)

dotenv.config({ path: path.join(__dirname, './.env'), quiet: true })

console.log('Building interactive-map as an npm package', new Date().toLocaleTimeString(), '\n')

// chunk.runtime can be a string or a Set of entrypoint names depending on how the chunk is reached
const belongsToMapRuntime = (runtime) => {
  if (!runtime) return false
  return typeof runtime === 'string' ? runtime === 'map' : [...runtime].includes('map')
}

export default {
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
    results: [
      path.join(__dirname, 'client/sass/results/index.scss')
    ],
    core: [
      path.join(__dirname, 'client/js/core.js')
    ],
    'product-1-client': [
      path.join(__dirname, 'client/js/product-1/product-1-client.js')
    ],
    'product-1': [
      path.join(__dirname, 'client/sass/product-1/index.scss'),
    ],
    about: [
      path.join(__dirname, 'client/js/about/about.js')
    ],
    'upload-shape-file': [
      path.join(__dirname, 'client/js/upload-file/upload-file-client.js')
    ]
  },
  devtool: 'source-map',
  mode: 'development',
  // Persist the module cache so only changed files are rebuilt, including across restarts of the watcher
  cache: {
    type: 'filesystem',
    buildDependencies: { config: [fileURLToPath(import.meta.url)] }
  },
  output: {
    filename: (pathData) => pathData.chunk.name === 'map' ? 'map/[name].js' : '[name].js',
    // async chunks pulled in by the map entry (e.g. dynamic imports) also land in map/
    chunkFilename: (pathData) => belongsToMapRuntime(pathData.chunk.runtime) ? 'map/[name].js' : '[name].js',
    path: path.resolve(__dirname, 'server/public/build')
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
}
