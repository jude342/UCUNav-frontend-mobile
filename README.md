# UCUNav Mobile

Expo and React Native mobile application for students and visitors using the UCUNav campus navigation system.

## Features

- Account registration, login, and password recovery
- Building and facility search
- Interactive 2D campus map with map pins and GPS-based location estimates
- Route guidance using configured waypoints and pathways
- Building and facility information, images, and administrator-entered accessibility notes
- Nearby places, favorites, and recent searches
- Campus announcements and Ask UCUNav
- Profile, help, and accessibility display preferences

## Technology

- Expo SDK 57
- React Native 0.86
- TypeScript
- Expo Router
- Axios
- Expo Location and Expo SecureStore
- React Native Gesture Handler and Reanimated
- React Native SVG

## Project structure

    src/
    ├── app/          File-based routes
    ├── admin/        Admin-only mobile tools
    ├── api/          Backend API clients and data types
    ├── components/   Shared UI and map components
    ├── screens/      Screen implementations
    ├── utils/        Location, routing, and session utilities
    └── theme.ts      Shared colors and styles

## Prerequisites

- Node.js and npm
- Android device with a compatible Expo Go version, or an Android emulator
- UCUNav backend running at an address reachable from the device

## Install and run

From the UCUNavMobile directory:

    npm install

Set the backend base URL in a local .env file at the project root:

    EXPO_PUBLIC_API_URL=http://<backend-host>:8080

Start Expo:

    npx expo start

To run the web version:

    npx expo start --web

A physical phone cannot use localhost to reach a backend running on your computer. For local phone testing, use the computer's LAN IP address and connect both devices to a reachable network. For production, use the deployed HTTPS API address. Configure the backend CORS allowlist for the origin used by Expo Web.

## Validation commands

    npx tsc --noEmit
    npm test

## Map and location data

Map location requires buildings with GPS latitude/longitude and matching map positions, plus saved calibration reference points. Route guidance requires administrator-configured waypoints and connected pathways. GPS is an estimate and may be less accurate indoors or near trees and buildings; the app is not an indoor positioning system.

## Configuration and privacy

Only public client configuration, such as EXPO_PUBLIC_API_URL, belongs in the mobile app environment. Keep API secrets such as GEMINI_API_KEY, database credentials, and email credentials on the backend. Do not commit local .env files, user tokens, or credentials.

[Visit Repository Backend](https://github.com/jude342/UCUNav-backend) <br>
[Visit Repository Admin](https://github.com/jude342/UCUNav-frontend-admin)
