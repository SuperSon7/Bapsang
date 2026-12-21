-- Full success only. Compare snapshots and supply @original_fk_index from BEFORE up.
-- Run as a batch without --force. Invalid input or a conflicting key stops at PREPARE.
-- Require all three exact definitions. A matching definition does not prove ownership.
SELECT COUNT(*) INTO @owned_shapes
FROM (
    SELECT table_name, index_name,
           GROUP_CONCAT(COALESCE(column_name, '?') ORDER BY seq_in_index) AS parts
    FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name IN ('posts', 'comment')
      AND index_name IN ('idx58_posts', 'idx58_roots', 'idx58_replies')
    GROUP BY table_name, index_name
    HAVING MIN(IF(non_unique = 1 AND sub_part IS NULL AND collation = 'A'
                  AND index_type = 'BTREE' AND is_visible = 'YES', 1, 0)) = 1
) AS keys_found
WHERE (table_name, index_name, parts) IN (
    ('posts', 'idx58_posts', 'post_status,created_at,id'),
    ('comment', 'idx58_roots', 'post_id,parent_id,created_at,id'),
    ('comment', 'idx58_replies', 'comment_group,parent_id,created_at,id')
);

SELECT COUNT(*), COUNT(IF(column_name = 'post_id' AND non_unique = 1
                           AND sub_part IS NULL AND collation = 'A'
                           AND index_type = 'BTREE' AND is_visible = 'YES', 1, NULL))
INTO @parts, @matching
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'comment'
  AND index_name = @original_fk_index;

SET @restore = CASE
    WHEN @owned_shapes <> 3 THEN 'STOP_missing_or_changed_paging_indexes'
    WHEN @original_fk_index IS NULL OR @original_fk_index NOT REGEXP '^[a-zA-Z0-9_]{1,64}$'
        THEN 'STOP_invalid_original_index_name'
    WHEN @parts = 1 AND @matching = 1 THEN 'SELECT 1'
    WHEN @parts = 0 THEN CONCAT('ALTER TABLE `comment` ADD INDEX `', @original_fk_index,
                               '` (post_id), ALGORITHM=INPLACE, LOCK=NONE')
    ELSE 'STOP_index_definition_changed'
END;
PREPARE restore_fk FROM @restore;

ALTER TABLE `comment` DROP INDEX idx58_replies, ALGORITHM=INPLACE, LOCK=NONE;

-- InnoDB may have removed the automatic post_id key when adding idx58_roots.
EXECUTE restore_fk;
DEALLOCATE PREPARE restore_fk;
ALTER TABLE `comment` DROP INDEX idx58_roots, ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE posts DROP INDEX idx58_posts, ALGORITHM=INPLACE, LOCK=NONE;
