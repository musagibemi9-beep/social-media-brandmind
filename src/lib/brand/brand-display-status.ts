/** Display lifecycle separately from setup completeness. No permission or database mutation. */
export function brandDisplayStatus(status:string|null|undefined,hasActivity:boolean):"Active"|"Available"|"Archived"{
 if(status==="archived")return "Archived";
 return status==="active"||hasActivity?"Active":"Available";
}
