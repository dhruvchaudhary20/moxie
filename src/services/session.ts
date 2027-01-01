import * as SecureStore from "expo-secure-store";
const key = "moxie.session.v1";
export const getSession = () => SecureStore.getItemAsync(key);
export const saveSession = (token: string) =>
  SecureStore.setItemAsync(key, token);
export const clearSession = () => SecureStore.deleteItemAsync(key);
