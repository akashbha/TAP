import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { ThemeProvider } from "./ThemeProvider.jsx";
import { MotionConfig } from "motion/react";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider><MotionConfig reducedMotion="user"><App /></MotionConfig></ThemeProvider>
  </React.StrictMode>,
);
