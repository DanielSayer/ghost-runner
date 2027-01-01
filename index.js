// Android can start the app without a screen to check for runs. Define the task
// before Router, which only loads route files when it renders.
import "./src/imports/sync/task";
import "expo-router/entry";
