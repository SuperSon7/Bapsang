-- Save this output before any ALTER. Review the stop conditions in README.md.
SELECT DATABASE(), @@hostname, @@port, VERSION(), @@foreign_key_checks;
SHOW CREATE TABLE posts;
SHOW CREATE TABLE `comment`;

SELECT table_name, index_name, non_unique, index_type, is_visible,
       GROUP_CONCAT(CONCAT(COALESCE(column_name, expression), ':', collation,
                           IFNULL(CONCAT('/', sub_part), ''))
                    ORDER BY seq_in_index) AS ordered_parts,
       index_comment
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name IN ('posts', 'comment')
GROUP BY table_name, index_name, non_unique, index_type, is_visible, index_comment
ORDER BY table_name, index_name;

-- Also flag shorter prefixes: InnoDB secondary keys can include the PK implicitly.
SELECT table_name, index_name,
       GROUP_CONCAT(COALESCE(column_name, '<expression>') ORDER BY seq_in_index) AS parts
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name IN ('posts', 'comment')
GROUP BY table_name, index_name
HAVING index_name IN ('idx58_posts', 'idx58_roots', 'idx58_replies')
    OR (table_name = 'posts' AND parts REGEXP '^post_status(,|$)')
    OR (table_name = 'comment' AND parts REGEXP '^(post_id|comment_group)(,|$)');

SELECT table_name, constraint_name, column_name, referenced_table_name, referenced_column_name
FROM information_schema.key_column_usage
WHERE table_schema = DATABASE() AND table_name IN ('posts', 'comment')
  AND referenced_table_name IS NOT NULL
ORDER BY table_name, constraint_name, ordinal_position;
