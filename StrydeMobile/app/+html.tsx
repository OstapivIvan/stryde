import {ScrollViewStyleReset} from "expo-router/html";
import type {PropsWithChildren} from "react";

/**
 * Custom HTML root for Expo web.
 * Injects Stryde brand scrollbar styles and global web resets.
 */
export default function Root({children}: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{__html: globalStyles}} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const globalStyles = `
  ::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  ::-webkit-scrollbar-track {
    background: #0A1A24;
  }
  ::-webkit-scrollbar-thumb {
    background: #1E3D50;
    border-radius: 999px;
    transition: background 0.2s;
  }
  ::-webkit-scrollbar-thumb:hover {
    background: #2B9EC8;
  }
  ::-webkit-scrollbar-corner {
    background: #0A1A24;
  }
  /* Firefox */
  * {
    scrollbar-width: thin;
    scrollbar-color: #1E3D50 #0A1A24;
  }

  ::selection {
    background: rgba(43, 158, 200, 0.25);
    color: #EBF6FA;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #0A1A24;
  }
`;
