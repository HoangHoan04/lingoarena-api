import { hasPermission, permissionMatrix, requiredPermission } from './permission-matrix';

test('suy ra quyền theo phương thức và đường dẫn', () => {
  const need = (method: string, path: string) => requiredPermission(method, `/api/admin/${path}`);
  expect(need('GET', 'course-builder/courses?x=1')).toBe('content.view');
  expect(need('POST', 'content/items/pagination')).toBe('content.view');
  expect(need('PATCH', 'course-builder/units/1')).toBe('content.edit');
  expect(need('POST', 'content/review/1/approve')).toBe('content.review');
  expect(need('POST', 'course-builder/courses/1/publish')).toBe('content.publish');
  expect(need('GET', 'course-builder/courses/1/publish-preview')).toBe('content.view');
  expect(need('GET', 'users/1/email')).toBe('users.edit');
  expect(need('GET', 'aixyz')).toBeNull();
});
test('quyền cao hơn kéo theo quyền xem, không kéo sang khu vực khác', () => {
  expect(hasPermission(['content.review'], 'content.view')).toBe(true);
  expect(hasPermission(['content.review'], 'content.edit')).toBe(false);
  expect(hasPermission(['content.view'], 'billing.view')).toBe(false);
  expect(hasPermission(['content.view'], null)).toBe(false);
  expect(permissionMatrix().find(row => row.area === 'reports').edit).toBeNull();
});
