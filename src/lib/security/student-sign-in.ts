// Name-based sign-in uses the existing hashed code and never selects an ambiguous account.
import {cleanFirstName,cleanLastInitial} from '../identity.ts'
import {verifySecret} from '../secrets.ts'

export function studentSignInName(first:string,initial:string){
 return {first:cleanFirstName(first).toLowerCase(),initial:cleanLastInitial(initial).toLowerCase()}
}

export function uniquePinMatch<T extends {password_hash:string}>(candidates:T[],pin:string):T|null{
 const matches=candidates.filter(c=>verifySecret(c.password_hash,pin))
 return matches.length===1?matches[0]:null
}
