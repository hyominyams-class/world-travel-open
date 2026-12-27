import {expect,it,vi} from 'vitest';
import {prepareWorldMeshVisibility} from '../src/life/worldMeshVisibility';

function mesh(name:string,replacedBySceneryKit=false){
 return {name,metadata:{replacedBySceneryKit},setEnabled:vi.fn()};
}

it('keeps ordinary geometry outside the seasonal and inventory updates',()=>{
 const building=mesh('Apartment brick'),book=mesh('Home_book'),packedWater=mesh('Pack_water');
 const foliage=mesh('namsan_DECIDUOUS_LEAVES_1'),litter=mesh('AUTUMN_LITTER'),blossoms=mesh('SPRING_BLOSSOMS');
 const update=prepareWorldMeshVisibility([building,book,packedWater,foliage,litter,blossoms]);
 update('summer',false);
 update('autumn',false);
 update('winter',true);

 expect(building.setEnabled).not.toHaveBeenCalled();
 expect(foliage.setEnabled.mock.calls).toEqual([[true],[true],[false]]);
 expect(litter.setEnabled.mock.calls).toEqual([[false],[true],[false]]);
 expect(book.setEnabled.mock.calls).toEqual([[false],[false],[true]]);
 expect(packedWater.setEnabled.mock.calls).toEqual([[false],[false],[false]]);
 expect(blossoms.setEnabled.mock.calls).toEqual([[false],[false],[false]]);
});

it('keeps the final authored rule and preserves the replacement override',()=>{
 const overlap=mesh('AUTUMN_LITTER SPRING_BLOSSOMS TREE_old_leaf');
 const replacedLeaf=mesh('namsan_DECIDUOUS_LEAVES_1',true);
 const replacedBook=mesh('Home_book',true);
 const update=prepareWorldMeshVisibility([overlap,replacedLeaf,replacedBook]);
 update('autumn',true);

 expect(overlap.setEnabled).toHaveBeenCalledExactlyOnceWith(true);
 expect(replacedLeaf.setEnabled).toHaveBeenCalledExactlyOnceWith(false);
 expect(replacedBook.setEnabled).toHaveBeenCalledExactlyOnceWith(false);
});
