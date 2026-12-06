import { initializeApp } from 'firebase/app'
import { getAnalytics } from 'firebase/analytics'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyDI9U2GVvsl0VpVGGQpCRAyboX4aGEChfI',
  authDomain: 'agriledger-16ff8.firebaseapp.com',
  projectId: 'agriledger-16ff8',
  storageBucket: 'agriledger-16ff8.firebasestorage.app',
  messagingSenderId: '9059385186',
  appId: '1:9059385186:web:f85ae5d503d17eb033f63b',
  measurementId: 'G-3ZMHD5MZL0',
}

export const app = initializeApp(firebaseConfig)
export const db = getFirestore(app)
export const analytics = typeof window !== 'undefined' ? getAnalytics(app) : null
