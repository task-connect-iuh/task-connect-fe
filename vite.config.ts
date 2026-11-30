import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Design System duoc vendor vao src/ds (xem project_ds_alias_deploy_fix) de
// repo nay build doc lap tren deploy host, khong con phu thuoc repo ngoai.
// Alias '@ds' phai khop voi "paths" trong tsconfig.app.json - mot ben lo bundler,
// mot ben lo type-check, lech nhau se ra hai ket qua resolve khac nhau.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@ds': path.resolve(__dirname, 'src/ds'),
      // Component DS nam ngoai repo nay nen khong co node_modules rieng: ep 'react'
      // va 'react-dom' (ke ca subpath nhu react/jsx-runtime) ve dung mot ban duy nhat
      // trong node_modules cua task-connect-fe, tranh loi khong resolve duoc khi build.
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
    },
  },
})
