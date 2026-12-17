import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.watchbox.player",
  appName: "WatchBox",
  webDir: "out",
  backgroundColor: "#0b0b10",
  android: { allowMixedContent: true },
  plugins: {
    LocalNotifications: { smallIcon: "ic_stat_icon", iconColor: "#7c5cff" },
  },
};

export default config;