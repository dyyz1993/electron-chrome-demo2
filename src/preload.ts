import { contextBridge, ipcRenderer } from 'electron'

/**
 * 预加载脚本：向渲染进程暴露安全 API
 */
function exposeAPI(): void {
  contextBridge.exposeInMainWorld('api', {
    /**
     * 获取系统信息（通过 IPC 调用主进程）
     */
    getSystemInfo: async (): Promise<{ platform: string; release: string; arch: string; cpus: number; memoryTotalGB: number }> => {
      return await ipcRenderer.invoke('get-system-info')
    }
  })
}

exposeAPI()

