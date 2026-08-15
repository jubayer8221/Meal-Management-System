/*
# Fix hostels.created_by to allow NULL

The `created_by` column was set as NOT NULL which prevents deleting users
who created hostels. Making it nullable allows the ON DELETE SET NULL
foreign key to work properly when a user is deleted.
*/

ALTER TABLE hostels ALTER COLUMN created_by DROP NOT NULL;
