/**
 * Firebase client authentication
 * Access to user info is provided by AuthContext
 */
import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, type User } from "firebase/auth";
import { firebaseConfig } from "./firebase-config";

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
export const GoogleProvider = new GoogleAuthProvider();
export type firebaseUser = User;
