import TerserPlugin from "terser-webpack-plugin";

export default {
  webpack: (config: Record<string, any>, env: string) => {
    if (env === "production") {
      // Disable source maps in production so unminified source is not shipped inside app.asar
      config.devtool = false;

      config.optimization = {
        ...config.optimization,
        minimize: true,
        minimizer: [
          new TerserPlugin({
            parallel: true,
            extractComments: false,
            terserOptions: {
              compress: {
                passes: 2,
              },
              mangle: true,
              format: {
                comments: false,
              },
            },
          }),
        ],
      };
    }

    return config;
  },
};
