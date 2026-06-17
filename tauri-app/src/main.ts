import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import "./styles.css";
import { markStartup, measureStartup } from "./lib/startupTiming";

markStartup("main:start");

createApp(App).use(createPinia()).mount("#app");

markStartup("vue:mounted");
measureStartup("main module to vue mounted", "main:start", "vue:mounted");
