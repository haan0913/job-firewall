import { defineConfig } from "wxt";

export default defineConfig({
  manifestVersion: 3,
  manifest: {
    name: "Job Firewall",
    description: "Click-to-scan job posts for bullshit signals using local contract validation.",
    version: "0.0.0",
    permissions: ["activeTab", "scripting"],
    host_permissions: [],
    action: {
      default_title: "Job Firewall",
    },
  },
});
