/** Stable Singapore action IDs reuse existing physical motions, not Seoul story state. */
const actions:Record<string,string>={sg_order:'order',sg_pay:'coffee_pay',sg_drink_pick:'coffee_pick',sg_drink_table:'coffee_table',sg_sit:'coffee_sit',sg_drink:'coffee_drink',sg_drink_down:'coffee_down',sg_snack_pick:'snack_pick',sg_eat:'snack_eat',sg_tidy:'snack_clean',sg_stand:'coffee_stand'};
export const motionId=(id:string|undefined):string=>id?actions[id]??id:'';
