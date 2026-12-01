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
  // TAM THOI de debug crash production (xem project_cookie_fix_followup) - DevTools se map
  // stack trace ve dung file/dong nguon thay vi ten bien minify (vd "AC", "BC"). Tat lai
  // (xoa dong nay) sau khi xong, khong nen de sourcemap lo vinh vien o production.
  build: {
    sourcemap: true,
  },
  server: {
    // Proxy /api sang backend thuc luc "npm run dev", khop voi BASE_URL tuong doi trong
    // src/api/client.ts (xem ghi chu o do ve ly do khong goi tuyet doi toi Railway nua).
    proxy: {
      '/api': {
        target: process.env.VITE_API_BASE_URL || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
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
