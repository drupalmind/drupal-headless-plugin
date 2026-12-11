<?php

declare(strict_types=1);

namespace Drupal\headless_editor\Controller;

use Drupal\Core\Access\CsrfRequestHeaderAccessCheck;
use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Entity\Entity\EntityFormDisplay;
use Drupal\Core\Field\FieldDefinitionInterface;
use Drupal\Core\Field\FieldItemListInterface;
use Drupal\Core\Field\Plugin\Field\FieldType\EntityReferenceItem;
use Drupal\file\FileInterface;
use Drupal\jsonapi\ResourceType\ResourceType;
use Drupal\node\Entity\NodeType;
use Drupal\node\NodeInterface;
use Drupal\user\Entity\Role;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Tells a decoupled editor what the signed-in user may do and see.
 *
 * Saving goes through JSON:API, which enforces the same entity and field
 * access again, so nothing here grants more than Drupal already allows.
 */
final class EditorController extends ControllerBase {

  /**
   * Base fields shown in the form's sidebar, as Claro does.
   */
  private const META_FIELDS = ['status', 'uid', 'created', 'promote', 'sticky', 'path', 'revision_log', 'langcode'];

  private const PAGE_SIZE = 25;

  /**
   * The signed-in user, their roles, and the content types they may create.
   */
  public function me(): JsonResponse {
    $account = $this->currentUser();
    if ($account->isAnonymous()) {
      return new JsonResponse(['authenticated' => FALSE]);
    }
    $user = $this->entityTypeManager()->getStorage('user')->load($account->id());
    $roles = [];
    foreach ($account->getRoles(TRUE) as $rid) {
      if ($role = Role::load($rid)) {
        $roles[] = ['id' => $rid, 'label' => (string) $role->label()];
      }
    }
    $handler = $this->entityTypeManager()->getAccessControlHandler('node');
    $types = [];
    foreach (NodeType::loadMultiple() as $type) {
      $types[] = [
        'id' => $type->id(),
        'label' => (string) $type->label(),
        'description' => trim(strip_tags((string) $type->getDescription())),
        'create' => $handler->createAccess($type->id(), $account),
      ];
    }
    $csrf = \Drupal::csrfToken();
    return new JsonResponse([
      'authenticated' => TRUE,
      'id' => $user->uuid(),
      'name' => $account->getDisplayName(),
      'roles' => $roles,
      'can' => [
        'overview' => $account->hasPermission('access content overview'),
        'drupal_admin' => $account->hasPermission('access administration pages'),
      ],
      'types' => $types,
      'csrf_token' => $csrf->get(CsrfRequestHeaderAccessCheck::TOKEN_KEY),
      'logout_token' => $csrf->get('user/logout'),
    ]);
  }

  /**
   * Content overview, like admin/content: newest first, with filters.
   */
  public function content(Request $request): JsonResponse {
    $account = $this->currentUser();
    $storage = $this->entityTypeManager()->getStorage('node');
    $query = $storage->getQuery()->accessCheck(TRUE);
    $type = (string) $request->query->get('type', '');
    if ($type !== '') {
      $query->condition('type', $type);
    }
    $status = (string) $request->query->get('status', '');
    if ($status === '1' || $status === '0') {
      $query->condition('status', (int) $status);
    }
    $search = trim((string) $request->query->get('q', ''));
    if ($search !== '') {
      $query->condition('title', $search, 'CONTAINS');
    }
    // Entity queries do not hide unpublished nodes, so apply the same rule
    // as the admin/content view: published, or your own if you may see it.
    if (!$account->hasPermission('bypass node access')) {
      $visible = $query->orConditionGroup()->condition('status', 1);
      if ($account->hasPermission('view own unpublished content')) {
        $visible->condition($query->andConditionGroup()->condition('status', 0)->condition('uid', $account->id()));
      }
      $query->condition($visible);
    }
    $total = (int) (clone $query)->count()->execute();
    $page = max(0, (int) $request->query->get('page', 0));
    $ids = $query->sort('changed', 'DESC')->range($page * self::PAGE_SIZE, self::PAGE_SIZE)->execute();

    $rows = [];
    /** @var \Drupal\node\NodeInterface $node */
    foreach ($storage->loadMultiple($ids) as $node) {
      if (!$node->access('view')) {
        continue;
      }
      $rows[] = [
        'id' => $node->uuid(),
        'nid' => (int) $node->id(),
        'type' => $node->bundle(),
        'type_label' => (string) ($node->get('type')->entity?->label() ?? $node->bundle()),
        'title' => (string) $node->label(),
        'status' => $node->isPublished(),
        'author' => $node->getOwner()?->getDisplayName(),
        'changed' => date('c', (int) $node->getChangedTime()),
        'can_update' => $node->access('update'),
        'can_delete' => $node->access('delete'),
      ];
    }
    return new JsonResponse(['rows' => $rows, 'total' => $total, 'page' => $page, 'page_size' => self::PAGE_SIZE]);
  }

  /**
   * The content type's form display, limited to fields this user may edit.
   *
   * With ?id=<uuid> it describes editing that node, with its current values;
   * without, creating a new one, with the field defaults.
   */
  public function form(Request $request, string $bundle): JsonResponse {
    $type = NodeType::load($bundle);
    if (!$type) {
      throw new NotFoundHttpException('No such content type.');
    }
    $storage = $this->entityTypeManager()->getStorage('node');
    $id = (string) $request->query->get('id', '');
    if ($id !== '') {
      $found = $storage->loadByProperties(['uuid' => $id, 'type' => $bundle]);
      $node = reset($found);
      if (!$node instanceof NodeInterface) {
        throw new NotFoundHttpException('No such content.');
      }
      if (!$node->access('update')) {
        throw new AccessDeniedHttpException('You may not edit this content.');
      }
    }
    else {
      if (!$this->entityTypeManager()->getAccessControlHandler('node')->createAccess($bundle)) {
        throw new AccessDeniedHttpException('You may not create this content type.');
      }
      $node = $storage->create(['type' => $bundle]);
    }

    $resource = $this->resourceType('node', $bundle);
    if (!$resource) {
      return new JsonResponse(['message' => "node--$bundle is not available in JSON:API, so it cannot be saved from the frontend."], 409);
    }

    $display = EntityFormDisplay::collectRenderDisplay($node, 'default');
    $components = $display->getComponents();
    uasort($components, fn($a, $b) => ($a['weight'] ?? 0) <=> ($b['weight'] ?? 0));
    $fields = [];
    $skipped = [];
    foreach ($components as $name => $component) {
      if (!$node->hasField($name)) {
        continue;
      }
      if ($name === 'langcode' && !$this->languageManager()->isMultilingual()) {
        continue;
      }
      $items = $node->get($name);
      if (!$items->access('edit')) {
        continue;
      }
      if (!$resource->isFieldEnabled($name)) {
        $skipped[] = ['name' => $name, 'label' => (string) $items->getFieldDefinition()->getLabel(), 'reason' => 'disabled in JSON:API'];
        continue;
      }
      $fields[] = $this->describeField($node, $items, $component, $resource);
    }

    $formats = [];
    foreach (filter_formats($this->currentUser()) as $format) {
      $formats[] = ['id' => $format->id(), 'label' => (string) $format->label()];
    }

    return new JsonResponse([
      'type' => ['id' => $type->id(), 'label' => (string) $type->label()],
      'jsonapi_type' => $resource->getTypeName(),
      'jsonapi_path' => $resource->getPath(),
      'entity' => $node->isNew() ? NULL : [
        'id' => $node->uuid(),
        'nid' => (int) $node->id(),
        'title' => (string) $node->label(),
        'status' => $node->isPublished(),
        'changed' => date('c', (int) $node->getChangedTime()),
      ],
      'access' => [
        'delete' => !$node->isNew() && $node->access('delete'),
      ],
      'formats' => $formats,
      'fields' => $fields,
      'skipped' => $skipped,
    ]);
  }

  /**
   * Suggestions for a reference field, using the field's own selection rules.
   */
  public function autocomplete(Request $request, string $bundle, string $field): JsonResponse {
    if (!NodeType::load($bundle)) {
      throw new NotFoundHttpException();
    }
    $node = $this->entityTypeManager()->getStorage('node')->create(['type' => $bundle]);
    if (!$node->hasField($field)) {
      throw new NotFoundHttpException();
    }
    $items = $node->get($field);
    $definition = $items->getFieldDefinition();
    if (!$this->isReference($definition) || !$items->access('edit')) {
      throw new AccessDeniedHttpException();
    }
    $search = trim((string) $request->query->get('q', ''));
    $handler = \Drupal::service('plugin.manager.entity_reference_selection')->getSelectionHandler($definition, $node);
    $matches = $handler->getReferenceableEntities($search, 'CONTAINS', 10);
    return new JsonResponse($this->referenceOptions($definition->getSetting('target_type'), $matches));
  }

  private function describeField(NodeInterface $node, FieldItemListInterface $items, array $component, ResourceType $resource): array {
    $definition = $items->getFieldDefinition();
    $storage = $definition->getFieldStorageDefinition();
    $name = $definition->getName();
    $is_reference = $this->isReference($definition);

    // JSON:API sends a field as a bare value when it has exactly one
    // non-internal property and a main property; otherwise as an object.
    $public_properties = array_keys(array_filter(
      $storage->getPropertyDefinitions(),
      fn($property) => !$property->isInternal(),
    ));
    $item_class = $definition->getItemDefinition()->getClass();
    $scalar = count($public_properties) === 1 && $item_class::mainPropertyName() !== NULL;

    $settings = array_filter($definition->getSettings(), fn($value) => is_scalar($value) || $value === NULL);
    $field = [
      'name' => $name,
      'public' => $resource->getPublicName($name),
      'label' => (string) $definition->getLabel(),
      'description' => trim(strip_tags((string) $definition->getDescription())),
      'required' => $definition->isRequired(),
      'type' => $definition->getType(),
      'widget' => $component['type'],
      'widget_settings' => $component['settings'] ?? [],
      'settings' => $settings,
      'cardinality' => $storage->getCardinality(),
      'region' => (!$definition instanceof \Drupal\field\FieldConfigInterface && in_array($name, self::META_FIELDS, TRUE)) ? 'meta' : 'main',
      'relationship' => $is_reference,
      'scalar' => $scalar,
      'properties' => $public_properties,
      'value' => $this->formValue($items, $is_reference),
    ];
    if ($is_reference) {
      $field['target_type'] = $definition->getSetting('target_type');
      $field['autocomplete'] = "/api/editor/autocomplete/node/{$node->bundle()}/$name";
      $target = $definition->getSetting('target_type');
      $target_bundles = $definition->getSetting('handler_settings')['target_bundles'] ?? NULL;
      foreach ($target_bundles ?: [$target] as $target_bundle) {
        $target_resource = $this->resourceType($target, $target_bundle);
        if (!$target_resource) {
          $field['problem'] = "$target--$target_bundle is not available in JSON:API, so this field cannot be saved from the frontend.";
        }
      }
    }
    if (in_array($component['type'], ['options_select', 'options_buttons'], TRUE) || str_starts_with($definition->getType(), 'list_')) {
      $field['options'] = $this->fieldOptions($node, $items, $is_reference);
    }
    if (in_array($definition->getType(), ['text', 'text_long', 'text_with_summary'], TRUE)) {
      $field['allowed_formats'] = array_values(array_filter($definition->getSetting('allowed_formats') ?? []));
    }
    return $field;
  }

  /**
   * Current or default values, one array per item, in JSON:API's shapes.
   */
  private function formValue(FieldItemListInterface $items, bool $is_reference): array {
    $values = [];
    $type = $items->getFieldDefinition()->getType();
    foreach ($items as $item) {
      $raw = $item->getValue();
      if ($is_reference) {
        $entity = $item->entity;
        if (!$entity) {
          continue;
        }
        $reference = [
          'type' => $this->resourceType($entity->getEntityTypeId(), $entity->bundle())?->getTypeName() ?? $entity->getEntityTypeId() . '--' . $entity->bundle(),
          'id' => $entity->uuid(),
          'label' => (string) $entity->label(),
          'meta' => array_intersect_key($raw, array_flip(['alt', 'title', 'description', 'display', 'width', 'height'])),
        ];
        if ($entity instanceof FileInterface) {
          $reference['url'] = $entity->createFileUrl();
          $reference['label'] = $entity->getFilename();
        }
        $values[] = $reference;
        continue;
      }
      if (in_array($type, ['created', 'changed', 'timestamp'], TRUE)) {
        $raw['value'] = isset($raw['value']) && $raw['value'] !== '' ? date('c', (int) $raw['value']) : NULL;
      }
      $values[] = $raw;
    }
    return $values;
  }

  private function fieldOptions(NodeInterface $node, FieldItemListInterface $items, bool $is_reference): array {
    $definition = $items->getFieldDefinition();
    if ($is_reference) {
      $handler = \Drupal::service('plugin.manager.entity_reference_selection')->getSelectionHandler($definition, $node);
      return $this->referenceOptions($definition->getSetting('target_type'), $handler->getReferenceableEntities(NULL, 'CONTAINS', 200));
    }
    $storage = $definition->getFieldStorageDefinition();
    $provider = $storage->getOptionsProvider($storage->getMainPropertyName(), $node);
    $options = [];
    foreach ($provider ? $provider->getSettableOptions($this->currentUser()) : [] as $value => $label) {
      if (is_array($label)) {
        // Option groups: flatten.
        foreach ($label as $inner_value => $inner_label) {
          $options[] = ['value' => $inner_value, 'label' => (string) $inner_label];
        }
        continue;
      }
      $options[] = ['value' => $value, 'label' => (string) $label];
    }
    return $options;
  }

  private function referenceOptions(string $target_type, array $matches): array {
    $storage = $this->entityTypeManager()->getStorage($target_type);
    $options = [];
    foreach ($matches as $bundle => $labels) {
      foreach ($storage->loadMultiple(array_keys($labels)) as $entity) {
        $options[] = [
          'type' => $this->resourceType($target_type, (string) $bundle)?->getTypeName() ?? "$target_type--$bundle",
          'id' => $entity->uuid(),
          'label' => (string) $entity->label(),
        ];
      }
    }
    return $options;
  }

  private function isReference(FieldDefinitionInterface $definition): bool {
    return is_a($definition->getItemDefinition()->getClass(), EntityReferenceItem::class, TRUE);
  }

  /**
   * The JSON:API resource type, or NULL when it is missing or disabled.
   */
  private function resourceType(string $entity_type, string $bundle): ?ResourceType {
    $resource = \Drupal::service('jsonapi.resource_type.repository')->get($entity_type, $bundle);
    return ($resource && !$resource->isInternal()) ? $resource : NULL;
  }

}
